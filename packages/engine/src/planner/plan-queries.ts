import { z } from "zod";
import type { Budget } from "../budget";
import { BudgetExceededError } from "../budget";
import type { ModelCandidate } from "../models/router";
import { AllModelsFailedError, generateStructured } from "../models/router";
import { guessMarketLanguage } from "../region";
import type { RunLog } from "../run-log";
import type {
	PlannedQuery,
	QueryGoal,
	QueryPlan,
	ResearchInput,
} from "../types";
import { QUERY_GOALS, queryGoalSchema } from "../types";
import { templateQueries } from "./templates";

/** Share of searches per goal (out of 15). `against` gets 5/15 = 33%. */
const GOAL_WEIGHTS: Record<QueryGoal, number> = {
	paid_tool: 4,
	paid_person: 2,
	workaround: 2,
	against: 5,
	customers: 2,
};

/** Design rule: at least 30% of searches look for counter-evidence. */
export const MIN_AGAINST_SHARE = 0.3;
/** Below this share of local-language queries we warn the founder. */
const MIN_LOCAL_SHARE = 1 / 3;

/** Splits `total` searches across goals (largest remainder), keeping the against-share rule. */
export function allocateQueries(total: number): Record<QueryGoal, number> {
	const weightSum = Object.values(GOAL_WEIGHTS).reduce((a, b) => a + b, 0);
	const raw = QUERY_GOALS.map((goal) => ({
		goal,
		exact: (GOAL_WEIGHTS[goal] * total) / weightSum,
	}));
	const allocation = Object.fromEntries(
		raw.map(({ goal, exact }) => [goal, Math.floor(exact)])
	) as Record<QueryGoal, number>;

	let left = total - Object.values(allocation).reduce((a, b) => a + b, 0);
	const byRemainder = [...raw].sort(
		(a, b) => b.exact - Math.floor(b.exact) - (a.exact - Math.floor(a.exact))
	);
	for (const { goal } of byRemainder) {
		if (left <= 0) {
			break;
		}
		allocation[goal] += 1;
		left -= 1;
	}

	const minAgainst = Math.ceil(total * MIN_AGAINST_SHARE);
	while (allocation.against < minAgainst) {
		const [donor] = [...QUERY_GOALS]
			.filter((g) => g !== "against" && allocation[g] > 0)
			.sort((a, b) => allocation[b] - allocation[a]);
		if (!donor) {
			break;
		}
		allocation[donor] -= 1;
		allocation.against += 1;
	}
	return allocation;
}

const modelPlanSchema = z.object({
	marketLanguage: z
		.string()
		.describe("ISO 639-1 code of the main language of the target market"),
	// No .max(): Google's structured output rejects long array limits; enforcePlanRules caps counts.
	queries: z.array(
		z.object({
			goal: queryGoalSchema,
			query: z.string(),
			language: z.string().describe("ISO 639-1 code of the query text"),
			rationale: z
				.string()
				.describe("One short sentence: what evidence this search should find"),
		})
	),
});
type ModelPlan = z.infer<typeof modelPlanSchema>;

const PLANNER_INSTRUCTIONS = `You plan web searches for a founder who wants to know whether a group of customers ALREADY SPENDS MONEY on a problem today.
You never judge the idea. You only design searches that surface checkable evidence, for and against.

Goals:
- paid_tool: products or services this customer buys for the problem, ideally with public prices (pricing pages, comparisons, reviews by this customer type).
- paid_person: evidence they pay people to handle it (job ads, freelancer or agency rates, public tenders).
- workaround: free or improvised solutions (spreadsheets, paper, generic free tools) described by the customers themselves, e.g. on forums.
- against: evidence that they do NOT pay or will not pay (complaints that tools are not worth it, cancelled subscriptions, "we just use Excel", failed startups in this space). Be genuinely skeptical.
- customers: how many such customers exist in the region and typical spending (official statistics, registries, industry reports).

Rules:
- Write short, specific queries (3 to 10 words), the way a sharp human researcher would type them.
- If the market language is not English, write about half of the queries in the market language, using local professional terms (e.g. "kiné", "cabinet", "logiciel"), and the rest in English.
- No duplicate or near-duplicate queries.
- Use the region name in queries where it helps.`;

function buildPrompt(
	input: ResearchInput,
	allocation: Record<QueryGoal, number>,
	marketLanguage: string
) {
	const counts = QUERY_GOALS.map((g) => `${g}: ${allocation[g]}`).join(", ");
	return [
		`Product idea: ${input.idea}`,
		`Region: ${input.region}`,
		`Founder's guess of the customer: ${input.targetCustomer ?? "(not given)"}`,
		`Likely market language: ${marketLanguage}`,
		`Write exactly this many queries per goal -> ${counts}.`,
	].join("\n");
}

const QUOTES = /["'`]/gu;
const WHITESPACE = /\s+/gu;
const MIN_QUERY_CHARS = 3;
const MAX_QUERY_CHARS = 200;
const MAX_RATIONALE_CHARS = 240;
const MAX_LANGUAGE_CHARS = 5;

function normalizeQuery(query: string): string {
	return query
		.toLowerCase()
		.replace(QUOTES, "")
		.replace(WHITESPACE, " ")
		.trim();
}

type DraftQuery = Omit<PlannedQuery, "id">;

/** Collects queries while rejecting duplicates and out-of-range lengths. */
class QueryCollector {
	readonly picked: DraftQuery[] = [];
	private readonly seen = new Set<string>();

	add(q: DraftQuery): boolean {
		const query = q.query.replace(WHITESPACE, " ").trim();
		const key = normalizeQuery(query);
		const badLength =
			query.length < MIN_QUERY_CHARS || query.length > MAX_QUERY_CHARS;
		if (badLength || this.seen.has(key)) {
			return false;
		}
		this.seen.add(key);
		this.picked.push({
			...q,
			query,
			language: q.language.toLowerCase().slice(0, MAX_LANGUAGE_CHARS),
			rationale: q.rationale.slice(0, MAX_RATIONALE_CHARS),
		});
		return true;
	}

	/** Adds candidates in order until `limit` were accepted; returns how many were added. */
	addUpTo(candidates: readonly DraftQuery[], limit: number): number {
		let added = 0;
		for (const candidate of candidates) {
			if (added >= limit) {
				break;
			}
			if (this.add(candidate)) {
				added += 1;
			}
		}
		return added;
	}
}

function planWarnings(
	picked: readonly DraftQuery[],
	marketLanguage: string,
	filled: number,
	hadModelQueries: boolean
): string[] {
	const warnings: string[] = [];
	const total = picked.length;
	if (filled > 0 && hadModelQueries) {
		warnings.push(
			`${filled} search(es) were filled from fixed templates because the AI plan was incomplete.`
		);
	}
	if (total === 0) {
		return warnings;
	}
	const against = picked.filter((q) => q.goal === "against").length;
	if (against / total < MIN_AGAINST_SHARE) {
		warnings.push("Fewer than 30% of searches look for counter-evidence.");
	}
	const local = picked.filter((q) => q.language === marketLanguage).length;
	if (marketLanguage !== "en" && local / total < MIN_LOCAL_SHARE) {
		warnings.push(
			`Only ${local} of ${total} searches are in the local language (${marketLanguage}); local evidence may be missed.`
		);
	}
	return warnings;
}

/**
 * Turns whatever the model returned into a plan that respects our rules:
 * per-goal counts, no duplicates, sane lengths, counter-evidence share.
 * Missing slots are filled with deterministic English templates.
 */
export function enforcePlanRules(
	input: ResearchInput,
	modelQueries: ModelPlan["queries"],
	allocation: Record<QueryGoal, number>,
	marketLanguage: string
): { queries: PlannedQuery[]; warnings: string[] } {
	const collector = new QueryCollector();
	const templates = templateQueries(input);
	let filled = 0;

	for (const goal of QUERY_GOALS) {
		const fromModel = collector.addUpTo(
			modelQueries.filter((q) => q.goal === goal),
			allocation[goal]
		);
		const fromTemplates = templates[goal].map((query) => ({
			goal,
			query,
			language: "en",
			rationale: "Template search (fallback)",
		}));
		filled += collector.addUpTo(fromTemplates, allocation[goal] - fromModel);
	}

	const { picked } = collector;
	const warnings = planWarnings(
		picked,
		marketLanguage,
		filled,
		modelQueries.length > 0
	);
	const queries = picked.map((q, i) => ({
		...q,
		id: `q${String(i + 1).padStart(2, "0")}`,
	}));
	return { queries, warnings };
}

export interface PlanQueriesOptions {
	budget: Budget;
	candidates: ModelCandidate[];
	input: ResearchInput;
	log: RunLog;
	/** Number of searches to plan; defaults to the run's search budget. */
	total?: number;
}

export async function planQueries(
	options: PlanQueriesOptions
): Promise<QueryPlan> {
	const { input, candidates, budget, log } = options;
	const total = options.total ?? budget.limits.searches;
	const allocation = allocateQueries(total);
	const guessedLanguage = guessMarketLanguage(input.region);

	try {
		const result = await generateStructured({
			candidates,
			schema: modelPlanSchema,
			instructions: PLANNER_INSTRUCTIONS,
			prompt: buildPrompt(input, allocation, guessedLanguage),
			budget,
			log,
			// Reasoning models spend most output tokens thinking before the JSON.
			maxOutputTokens: 8000,
		});
		const marketLanguage = (result.object.marketLanguage || guessedLanguage)
			.toLowerCase()
			.slice(0, 5);
		const { queries, warnings } = enforcePlanRules(
			input,
			result.object.queries,
			allocation,
			marketLanguage
		);
		log.add({
			step: "plan",
			level: warnings.length > 0 ? "warn" : "info",
			message: `Planned ${queries.length} searches with ${result.provider}/${result.modelId}`,
			data: { warnings },
		});
		return {
			marketLanguage,
			queries,
			source: "model",
			modelId: result.modelId,
			warnings,
		};
	} catch (error) {
		if (
			!(
				error instanceof AllModelsFailedError ||
				error instanceof BudgetExceededError
			)
		) {
			throw error;
		}
		const { queries, warnings } = enforcePlanRules(
			input,
			[],
			allocation,
			guessedLanguage
		);
		const allWarnings = [
			"The AI planner was unavailable, so fixed English search templates were used. Results will be less targeted.",
			...warnings,
		];
		log.add({
			step: "plan",
			level: "warn",
			message: `Planner fell back to templates (${queries.length} searches)`,
			data: { error: error.message },
		});
		return {
			marketLanguage: guessedLanguage,
			queries,
			source: "template",
			warnings: allWarnings,
		};
	}
}

const counterSchema = z.object({
	queries: z.array(
		z.object({
			query: z.string(),
			language: z.string().describe("ISO 639-1 code of the query text"),
			rationale: z
				.string()
				.describe(
					"One short sentence: what counter-evidence this search should find"
				),
		})
	),
});

const COUNTER_INSTRUCTIONS = `${PLANNER_INSTRUCTIONS}

Now the founder asks you to search HARDER for evidence AGAINST the idea: signs that these customers do not pay, stopped paying, use free options, or that startups in this space failed. Write only new searches that differ from the ones already run.`;

export interface PlanCounterOptions extends PlanQueriesOptions {
	/** Searches already in the plan; new ones must differ. */
	existing: readonly PlannedQuery[];
}

/**
 * Extra "against" searches for "Search harder against this idea". Same
 * fallback as the main planner: fixed templates when no model answers.
 */
export async function planCounterQueries(
	options: PlanCounterOptions
): Promise<PlannedQuery[]> {
	const { input, candidates, budget, log, existing } = options;
	const total = options.total ?? budget.remaining("counterSearches");
	const collector = new QueryCollector();
	for (const q of existing) {
		collector.add(q);
	}
	const before = collector.picked.length;
	const language = guessMarketLanguage(input.region);

	try {
		const { object } = await generateStructured({
			candidates,
			schema: counterSchema,
			instructions: COUNTER_INSTRUCTIONS,
			prompt: `${buildPrompt(input, { ...allocateQueries(0), against: total }, language)}\n\nAlready searched:\n${existing.map((q) => `- ${q.query}`).join("\n")}`,
			budget,
			log,
			maxOutputTokens: 4000,
		});
		collector.addUpTo(
			object.queries.map((q) => ({
				...q,
				goal: "against" as const,
				counter: true,
			})),
			total
		);
	} catch (error) {
		if (
			!(
				error instanceof AllModelsFailedError ||
				error instanceof BudgetExceededError
			)
		) {
			throw error;
		}
		log.add({
			step: "plan",
			level: "warn",
			message: "Counter-search planner fell back to templates",
		});
	}
	const added = collector.picked.length - before;
	collector.addUpTo(
		templateQueries(input).against.map((query) => ({
			goal: "against" as const,
			query,
			language: "en",
			rationale: "Template search (fallback)",
			counter: true,
		})),
		total - added
	);

	return collector.picked.slice(before).map((q, i) => ({
		...q,
		id: `c${String(i + 1 + existing.filter((e) => e.counter).length).padStart(2, "0")}`,
	}));
}
