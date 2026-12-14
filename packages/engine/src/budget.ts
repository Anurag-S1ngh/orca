import { z } from "zod";
import type { BudgetResource } from "./budget-error";
import { BudgetExceededError } from "./budget-error";

export { BudgetExceededError, type BudgetResource } from "./budget-error";

/**
 * Hard limits per research run. They keep every run inside free tiers and are
 * shown to the founder live ("12/15 searches · 19 AI calls").
 */
export const budgetLimitsSchema = z.object({
	searches: z.number().int().positive(),
	/** Extra searches the founder can unlock with "Search harder against this idea". */
	counterSearches: z.number().int().nonnegative(),
	pages: z.number().int().positive(),
	/** Extra pages for the counter-searches, so they work after the main 40 are read. */
	counterPages: z.number().int().nonnegative(),
	aiCalls: z.number().int().positive(),
	maxCharsPerPage: z.number().int().positive(),
});
export type BudgetLimits = z.infer<typeof budgetLimitsSchema>;

export const DEFAULT_BUDGET: BudgetLimits = {
	searches: 15,
	counterSearches: 5,
	pages: 40,
	counterPages: 10,
	// ~11 successful calls for 40 pages; the rest absorbs failed attempts on busy free models.
	aiCalls: 40,
	maxCharsPerPage: 12_000,
};

export const budgetUsageSchema = z.object({
	searches: z.number().int().nonnegative(),
	counterSearches: z.number().int().nonnegative(),
	pages: z.number().int().nonnegative(),
	// Default: runs saved before counter-search existed.
	counterPages: z.number().int().nonnegative().default(0),
	aiCalls: z.number().int().nonnegative(),
	inputTokens: z.number().int().nonnegative(),
	outputTokens: z.number().int().nonnegative(),
	/** Searches or pages served from cache: free and fast. */
	cacheHits: z.number().int().nonnegative(),
	/** Real calls to a search provider (cache misses), for the AI disclosure. */
	providerCalls: z.number().int().nonnegative(),
});
export type BudgetUsage = z.infer<typeof budgetUsageSchema>;

export const EMPTY_USAGE: BudgetUsage = {
	searches: 0,
	counterSearches: 0,
	pages: 0,
	counterPages: 0,
	aiCalls: 0,
	inputTokens: 0,
	outputTokens: 0,
	cacheHits: 0,
	providerCalls: 0,
};

/**
 * Serializable budget tracker. Each pipeline step runs in a separate short
 * request, so the usage is loaded from a snapshot and saved back afterwards.
 */
export class Budget {
	readonly limits: BudgetLimits;
	private readonly state: BudgetUsage;

	constructor(
		limits: BudgetLimits = DEFAULT_BUDGET,
		usage: BudgetUsage = EMPTY_USAGE
	) {
		this.limits = limits;
		this.state = { ...usage };
	}

	remaining(resource: BudgetResource): number {
		return Math.max(0, this.limits[resource] - this.state[resource]);
	}

	canUse(resource: BudgetResource, amount = 1): boolean {
		return this.remaining(resource) >= amount;
	}

	/** Consumes budget or throws BudgetExceededError. */
	use(resource: BudgetResource, amount = 1): void {
		if (!this.canUse(resource, amount)) {
			throw new BudgetExceededError(resource, this.limits[resource]);
		}
		this.state[resource] += amount;
	}

	/** Gives back budget reserved for work that produced nothing (e.g. every search provider failed). */
	refund(resource: BudgetResource, amount = 1): void {
		this.state[resource] = Math.max(0, this.state[resource] - amount);
	}

	addTokens(
		inputTokens: number | undefined,
		outputTokens: number | undefined
	): void {
		this.state.inputTokens += inputTokens ?? 0;
		this.state.outputTokens += outputTokens ?? 0;
	}

	recordCacheHit(): void {
		this.state.cacheHits += 1;
	}

	recordProviderCall(): void {
		this.state.providerCalls += 1;
	}

	snapshot(): BudgetUsage {
		return { ...this.state };
	}
}
