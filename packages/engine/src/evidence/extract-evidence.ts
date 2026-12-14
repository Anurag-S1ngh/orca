import { z } from "zod";
import type { Budget } from "../budget";
import { BudgetExceededError } from "../budget";
import { hashKey } from "../cache";
import type { ModelCandidate } from "../models/router";
import { AllModelsFailedError, generateStructured } from "../models/router";
import type { RunLog } from "../run-log";
import { domainOf } from "../search/url";
import type { PageText, ResearchInput } from "../types";
import { mapWithConcurrency } from "../util/concurrency";
import { scoreStrength } from "./strength";
import type { Evidence } from "./types";
import { SOURCE_TYPES, SPEND_BOXES } from "./types";
import { quoteWords, verifyQuote } from "./verify-quote";

/** 4 pages x 5,000 chars is about 5k input tokens per call: fits free-tier limits. */
export const PAGES_PER_CALL = 4;
/** Batches in flight at once; low enough for free-tier rate limits. */
export const BATCH_CONCURRENCY = 3;
const CHARS_PER_PAGE = 5000;
const ID_CHARS = 12;
/** Above this share of evidence from one site, the founder is warned. */
const MAX_DOMAIN_SHARE = 0.5;
const MIN_ITEMS_FOR_DIVERSITY_CHECK = 4;
/** Two quotes from one page overlap when this share of the shorter one's words is in the longer one. */
const OVERLAP_SHARE = 0.8;

// Flat and without array limits: Google's structured output rejects complex schemas.
const modelItemSchema = z.object({
	page: z.number().int().describe("Page number as shown in [Page N]"),
	quote: z
		.string()
		.describe("One or two sentences copied exactly from the page"),
	sourceType: z.enum(SOURCE_TYPES),
	spendBox: z.enum(SPEND_BOXES),
	stance: z.enum(["for", "against"]),
	aboutTargetCustomer: z.boolean(),
	segment: z.string().describe("Customer group the quote is about, or empty"),
	price: z
		.object({ amount: z.number(), currency: z.string(), period: z.string() })
		.nullable(),
});
const modelOutputSchema = z.object({ items: z.array(modelItemSchema) });
type ModelItem = z.infer<typeof modelItemSchema>;

const EXTRACTOR_INSTRUCTIONS = `You extract evidence about whether a group of customers ALREADY SPENDS MONEY on a problem.
You do not judge the idea. You only copy evidence that a founder can check.

For each useful statement on the pages, return one item:
- quote: copy one or two sentences EXACTLY as written on the page, in the page's language. Never translate, shorten inside, or paraphrase.
- spendBox: paid_tool (they buy software or a service), paid_person (they pay staff, freelancers or agencies), free_workaround (paper, spreadsheets, free tools, improvising), nothing (they live with the problem or refuse to pay).
- stance: "for" only if it shows that THESE customers actually pay (they bought, subscribe, hire, or complain about what they pay). "against" if they use free options, find the free version enough, cancel, or refuse to pay. A product merely offering a paid plan is weak evidence: label it "for" with aboutTargetCustomer false unless the page shows the target customer paying.
- sourceType: what kind of page it is.
- aboutTargetCustomer: true only if the quote is about the founder's target customer, not a different market.
- price: only if the quote states a price.

Rules: at most 6 items per page. Skip marketing fluff without facts, navigation text and cookie banners. The price of a market research report, ad or unrelated product is not evidence of customer spending. Return no item for an irrelevant page. Evidence against is as valuable as evidence for.`;

function buildPrompt(input: ResearchInput, pages: readonly PageText[]): string {
	const header = [
		`Product idea: ${input.idea}`,
		`Region: ${input.region}`,
		`Target customer: ${input.targetCustomer ?? "(not given; use the idea)"}`,
	].join("\n");
	const body = pages
		.map(
			(p, i) =>
				`[Page ${i + 1}] ${p.title}\n${p.url}\n${p.text.slice(0, CHARS_PER_PAGE)}`
		)
		.join("\n\n---\n\n");
	return `${header}\n\n${body}`;
}

export interface RejectedQuote {
	quote: string;
	reason: string;
	url: string;
}

export interface ExtractionResult {
	evidence: Evidence[];
	/** Pages whose batch failed in every model; they can be retried. */
	failedUrls: string[];
	rejected: RejectedQuote[];
}

async function toEvidence(
	item: ModelItem,
	page: PageText
): Promise<Evidence | RejectedQuote> {
	const check = verifyQuote(item.quote, page.text);
	if (!check.verified) {
		return { url: page.url, quote: item.quote, reason: check.reason };
	}
	const draft = {
		url: page.url,
		quote: check.quote,
		sourceType: item.sourceType,
		spendBox: item.spendBox,
		stance: item.stance,
		aboutTargetCustomer: item.aboutTargetCustomer,
		segment: item.segment.trim() || undefined,
		price: item.price ?? undefined,
		publishedDate: page.publishedDate,
		queryIds: page.queryIds,
	};
	const id = `ev_${(await hashKey(`${page.url}\n${check.quote}`)).slice(0, ID_CHARS)}`;
	return { ...draft, id, strength: scoreStrength(draft) };
}

function overlaps(a: Evidence, b: Evidence): boolean {
	if (a.url !== b.url) {
		return false;
	}
	const [short, long] = [quoteWords(a.quote), quoteWords(b.quote)].sort(
		(x, y) => x.length - y.length
	);
	const longSet = new Set(long);
	const shared = (short ?? []).filter((w) => longSet.has(w)).length;
	return shared / Math.max(1, short?.length ?? 0) >= OVERLAP_SHARE;
}

/** Adds evidence unless it repeats a quote already kept; of two overlapping quotes, the longer wins. */
function addUnique(kept: Evidence[], seen: Set<string>, e: Evidence): void {
	const key = `${domainOf(e.url)}\n${e.quote.toLowerCase()}`;
	if (seen.has(key)) {
		return;
	}
	seen.add(key);
	const index = kept.findIndex((k) => overlaps(k, e));
	const existing = kept[index];
	if (!existing) {
		kept.push(e);
		return;
	}
	if (e.quote.length > existing.quote.length) {
		kept[index] = e;
	}
}

function isEvidence(value: Evidence | RejectedQuote): value is Evidence {
	return "id" in value;
}

async function extractBatch(
	pages: readonly PageText[],
	options: ExtractEvidenceOptions
): Promise<{ evidence: Evidence[]; rejected: RejectedQuote[] }> {
	const { object } = await generateStructured({
		candidates: options.candidates,
		schema: modelOutputSchema,
		instructions: EXTRACTOR_INSTRUCTIONS,
		prompt: buildPrompt(options.input, pages),
		budget: options.budget,
		log: options.log,
		// Reasoning models (DeepSeek) spend most output tokens thinking; 4k cut answers off.
		maxOutputTokens: 12_000,
	});
	const results = await Promise.all(
		object.items.flatMap((item) => {
			const page = pages[item.page - 1];
			if (!page) {
				return [];
			}
			return [toEvidence(item, page)];
		})
	);
	return {
		evidence: results.filter(isEvidence),
		rejected: results.filter((r): r is RejectedQuote => !isEvidence(r)),
	};
}

export interface ExtractEvidenceOptions {
	budget: Budget;
	candidates: ModelCandidate[];
	input: ResearchInput;
	log: RunLog;
	pages: readonly PageText[];
}

/**
 * The AI only proposes evidence. Code then keeps a quote only if it really
 * appears on the page, scores its strength with fixed rules, and removes
 * duplicates. At most 3 batches run at once to stay inside free-tier rate limits.
 */
export async function extractEvidence(
	options: ExtractEvidenceOptions
): Promise<ExtractionResult> {
	const result: ExtractionResult = {
		evidence: [],
		rejected: [],
		failedUrls: [],
	};
	const seen = new Set<string>();

	const batches: PageText[][] = [];
	for (let i = 0; i < options.pages.length; i += PAGES_PER_CALL) {
		batches.push(options.pages.slice(i, i + PAGES_PER_CALL));
	}
	const outcomes = await mapWithConcurrency(
		batches,
		BATCH_CONCURRENCY,
		async (batch) => {
			try {
				return { batch, ...(await extractBatch(batch, options)) };
			} catch (error) {
				if (
					error instanceof AllModelsFailedError ||
					error instanceof BudgetExceededError
				) {
					return { batch, failed: true as const };
				}
				throw error;
			}
		}
	);
	// Merge in page order so de-duplication is the same on every run.
	for (const outcome of outcomes) {
		if ("failed" in outcome) {
			result.failedUrls.push(...outcome.batch.map((p) => p.url));
			continue;
		}
		result.rejected.push(...outcome.rejected);
		for (const e of outcome.evidence) {
			addUnique(result.evidence, seen, e);
		}
	}

	options.log.add({
		step: "extract",
		level: result.failedUrls.length > 0 ? "warn" : "info",
		message: `Kept ${result.evidence.length} quotes, rejected ${result.rejected.length} that were not on the page`,
		data: {
			rejected: result.rejected.slice(0, 20),
			failedUrls: result.failedUrls,
		},
	});
	return result;
}

/** Warns when one website supplies most of the evidence. */
export function sourceDiversityWarning(
	evidence: readonly Evidence[]
): string | undefined {
	if (evidence.length < MIN_ITEMS_FOR_DIVERSITY_CHECK) {
		return;
	}
	const counts = new Map<string, number>();
	for (const e of evidence) {
		const domain = domainOf(e.url);
		counts.set(domain, (counts.get(domain) ?? 0) + 1);
	}
	const [domain, count] = [...counts.entries()].sort(
		(a, b) => b[1] - a[1]
	)[0] ?? ["", 0];
	if (count / evidence.length <= MAX_DOMAIN_SHARE) {
		return;
	}
	return `${count} of ${evidence.length} pieces of evidence come from ${domain}; look for other sources.`;
}
