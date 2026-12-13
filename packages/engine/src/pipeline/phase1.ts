import type { BudgetLimits, BudgetUsage } from "../budget";
import { Budget, DEFAULT_BUDGET } from "../budget";
import type { Cache } from "../cache";
import type { ModelCandidate } from "../models/router";
import { planQueries } from "../planner/plan-queries";
import { readPages } from "../reader/read-pages";
import type { RunLog } from "../run-log";
import { mergeResults, selectPages } from "../search/merge";
import type { SearchProvider } from "../search/provider";
import type { QueryOutcome } from "../search/router";
import { SearchRouter } from "../search/router";
import type { PageFailure, PageText, QueryPlan, ResearchInput } from "../types";

export interface Phase1Options {
	cache: Cache;
	candidates: ModelCandidate[];
	fetchImpl?: typeof fetch;
	input: ResearchInput;
	limits?: BudgetLimits;
	log: RunLog;
	providers: SearchProvider[];
}

export interface Phase1Result {
	disabledProviders: Record<string, string>;
	failures: PageFailure[];
	outcomes: QueryOutcome[];
	pages: PageText[];
	plan: QueryPlan;
	uniqueResults: number;
	usage: BudgetUsage;
}

/**
 * Phase 1 end to end: idea -> search plan -> searches -> clean page texts.
 * The server runs the same building blocks as separate short steps; this
 * single-call version is for the CLI, tests and local experiments.
 */
export async function runPhase1(options: Phase1Options): Promise<Phase1Result> {
	const { input, cache, log } = options;
	const budget = new Budget(options.limits ?? DEFAULT_BUDGET);

	const plan = await planQueries({
		input,
		candidates: options.candidates,
		budget,
		log,
	});

	const router = new SearchRouter({
		providers: options.providers,
		cache,
		budget,
		log,
		region: input.region,
	});
	const { results, outcomes } = await router.runQueries(plan.queries);

	const merged = mergeResults(results);
	const targets = selectPages(
		merged,
		plan.queries.map((q) => q.id),
		budget.remaining("pages")
	);
	const { pages, failures } = await readPages({
		targets,
		budget,
		cache,
		log,
		fetchImpl: options.fetchImpl,
	});

	return {
		plan,
		outcomes,
		uniqueResults: merged.length,
		pages,
		failures,
		usage: budget.snapshot(),
		disabledProviders: Object.fromEntries(router.disabledProviders),
	};
}
