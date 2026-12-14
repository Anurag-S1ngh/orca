import { z } from "zod";
import type { Budget } from "../budget";
import type { ModelCandidate } from "../models/router";
import { generateStructured } from "../models/router";
import type { RunLog } from "../run-log";
import { domainOf } from "../search/url";
import type { ResearchInput } from "../types";
import type { Evidence } from "./types";

const QUOTE_CHARS = 280;
const INLINE_IDS = /\s*\[ev_[0-9a-f]+\]/gu;

/** The model often repeats citations inside the sentence; they are shown separately. */
function stripIds(text: string): string {
	return text.replace(INLINE_IDS, "").trim();
}
const MAX_ITEMS = 6;

const citedText = z.object({
	text: z.string().describe("One sentence"),
	evidenceIds: z
		.array(z.string())
		.describe("IDs of the quotes that support this sentence"),
});

const modelSchema = z.object({
	competitors: z.array(
		z.object({
			name: z.string(),
			pricing: z.string().describe("Price as stated in the quotes, or empty"),
			complaint: z
				.string()
				.describe("Main complaint from the quotes, or empty"),
			evidenceIds: z.array(z.string()),
		})
	),
	gaps: z.array(citedText),
	devilsAdvocate: z.array(citedText),
});

export const synthesisSchema = z.object({
	competitors: z.array(
		z.object({
			name: z.string(),
			pricing: z.string(),
			complaint: z.string(),
			evidenceIds: z.array(z.string()).min(1),
		})
	),
	gaps: z.array(
		z.object({ text: z.string(), evidenceIds: z.array(z.string()).min(1) })
	),
	devilsAdvocate: z.array(
		z.object({ text: z.string(), evidenceIds: z.array(z.string()).min(1) })
	),
	/** Sentences the model wrote without a valid citation; removed, counted for transparency. */
	droppedUncited: z.number().int().nonnegative(),
	modelId: z.string(),
});
export type Synthesis = z.infer<typeof synthesisSchema>;

const INSTRUCTIONS = `You summarise checked evidence for a founder. Use ONLY the quotes given; every sentence must cite the IDs of the quotes that support it. Never invent facts, names or prices.

Return:
- competitors: products or services that these customers pay for, named in the quotes, with their stated price and the main complaint about them.
- gaps: unmet needs that 2 or more quotes point to (complaints, missing features, groups nobody serves).
- devilsAdvocate: the strongest case AGAINST the current headline verdict, built only from the quotes. If the verdict is "yes", argue they will not pay for a new product; if "no", argue they might. Be specific and fair.
At most ${MAX_ITEMS} items per list. Short, plain sentences.`;

function formatEvidence(evidence: readonly Evidence[]): string {
	return evidence
		.map(
			(e) =>
				`[${e.id}] ${e.stance} · ${e.spendBox} · ${e.strength}${e.segment ? ` · ${e.segment}` : ""} · ${domainOf(e.url)}\n"${e.quote.slice(0, QUOTE_CHARS)}"`
		)
		.join("\n");
}

/** Keeps only items whose citations point at real evidence; drops the rest and counts them. */
export function keepCited<T extends { evidenceIds: string[] }>(
	items: readonly T[],
	known: ReadonlySet<string>
): { kept: T[]; dropped: number } {
	const kept: T[] = [];
	let dropped = 0;
	for (const item of items.slice(0, MAX_ITEMS)) {
		const evidenceIds = [
			...new Set(item.evidenceIds.filter((id) => known.has(id))),
		];
		if (evidenceIds.length === 0) {
			dropped += 1;
			continue;
		}
		kept.push({ ...item, evidenceIds });
	}
	return { kept, dropped };
}

export interface SynthesizeOptions {
	budget: Budget;
	candidates: ModelCandidate[];
	/** Evidence the founder has not marked "not relevant". */
	evidence: readonly Evidence[];
	input: ResearchInput;
	log: RunLog;
	verdict: string;
}

/**
 * Competitors, gaps and a devil's-advocate case, written by the model but
 * checked by code: a sentence survives only if it cites at least one real
 * quote ID, so every claim links back to a source on the page.
 */
export async function synthesize(
	options: SynthesizeOptions
): Promise<Synthesis> {
	const { input, evidence, verdict } = options;
	const result = await generateStructured({
		candidates: options.candidates,
		schema: modelSchema,
		instructions: INSTRUCTIONS,
		prompt: [
			`Product idea: ${input.idea}`,
			`Region: ${input.region}`,
			`Target customer: ${input.targetCustomer ?? "(not given)"}`,
			`Current headline verdict: ${verdict}`,
			"",
			formatEvidence(evidence),
		].join("\n"),
		budget: options.budget,
		log: options.log,
		maxOutputTokens: 8000,
	});
	const known = new Set(evidence.map((e) => e.id));
	const { object } = result;
	const competitors = keepCited(
		object.competitors.map((c) => ({
			...c,
			pricing: stripIds(c.pricing),
			complaint: stripIds(c.complaint),
		})),
		known
	);
	const gaps = keepCited(
		object.gaps.map((g) => ({ ...g, text: stripIds(g.text) })),
		known
	);
	const devil = keepCited(
		object.devilsAdvocate.map((d) => ({ ...d, text: stripIds(d.text) })),
		known
	);
	return {
		competitors: competitors.kept,
		gaps: gaps.kept,
		devilsAdvocate: devil.kept,
		droppedUncited: competitors.dropped + gaps.dropped + devil.dropped,
		modelId: result.modelId,
	};
}
