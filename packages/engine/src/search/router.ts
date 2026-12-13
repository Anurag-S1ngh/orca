import type { Budget } from "../budget";
import type { Cache } from "../cache";
import { CACHE_TTL, hashKey } from "../cache";
import type { RunLog } from "../run-log";
import type { PlannedQuery, SearchResult } from "../types";
import { mapWithConcurrency } from "../util/concurrency";
import type { ProviderResult, SearchProvider } from "./provider";
import { SearchProviderError } from "./provider";
import { isBlockedDomain, normalizeUrl } from "./url";

export const DEFAULT_RESULTS_PER_QUERY = 5;
/** Raw page text kept in the search cache; the reader trims further. */
const MAX_CACHED_RAW_CHARS = 30_000;

interface CachedSearch {
	provider: string;
	results: ProviderResult[];
}

export interface QueryOutcome {
	error?: string;
	fromCache: boolean;
	provider?: string;
	queryId: string;
	resultCount: number;
}

export interface SearchRouterOptions {
	budget: Budget;
	cache: Cache;
	concurrency?: number;
	log: RunLog;
	/** Tried in order; the first that succeeds wins. */
	providers: SearchProvider[];
	region?: string;
	resultsPerQuery?: number;
}

function toSearchResults(
	raw: ProviderResult[],
	queryId: string,
	provider: string
): SearchResult[] {
	const results: SearchResult[] = [];
	for (const r of raw) {
		const url = normalizeUrl(r.url);
		if (!url || isBlockedDomain(url)) {
			continue;
		}
		results.push({
			url,
			title: r.title,
			snippet: r.snippet,
			provider,
			queryId,
			rank: results.length,
			rawContent: r.rawContent,
			publishedDate: r.publishedDate,
		});
	}
	return results;
}

/**
 * Runs planned searches with caching and provider failover. A provider that
 * fails with auth/quota/blocked errors is switched off for the rest of the
 * request (circuit breaker), so one dead provider does not cost a timeout per query.
 */
export class SearchRouter {
	private readonly options: SearchRouterOptions;
	private readonly disabled = new Map<string, string>();

	constructor(options: SearchRouterOptions) {
		this.options = options;
	}

	get disabledProviders(): ReadonlyMap<string, string> {
		return this.disabled;
	}

	async runQueries(
		queries: readonly PlannedQuery[],
		kind: "searches" | "counterSearches" = "searches"
	): Promise<{ results: SearchResult[]; outcomes: QueryOutcome[] }> {
		const outcomes = await mapWithConcurrency(
			queries,
			this.options.concurrency ?? 3,
			(q) => this.runQuery(q, kind)
		);
		return {
			results: outcomes.flatMap((o) => o.results),
			outcomes: outcomes.map(({ results: _results, ...outcome }) => outcome),
		};
	}

	async runQuery(
		query: PlannedQuery,
		kind: "searches" | "counterSearches" = "searches"
	): Promise<QueryOutcome & { results: SearchResult[] }> {
		const { budget, cache, log } = this.options;
		const maxResults =
			this.options.resultsPerQuery ?? DEFAULT_RESULTS_PER_QUERY;
		if (!budget.canUse(kind)) {
			const error = `Search budget used up (${budget.limits[kind]} per run)`;
			log.add({
				step: "search",
				level: "warn",
				message: `Skipped "${query.query}"`,
				data: { error },
			});
			return {
				queryId: query.id,
				fromCache: false,
				resultCount: 0,
				error,
				results: [],
			};
		}
		budget.use(kind);

		const key = await hashKey(
			JSON.stringify([
				query.query.toLowerCase(),
				query.language,
				this.options.region ?? "",
				maxResults,
			])
		);
		const cached = await cache.get<CachedSearch>("search", key);
		if (cached) {
			budget.recordCacheHit();
			const results = toSearchResults(
				cached.results,
				query.id,
				cached.provider
			);
			log.add({
				step: "search",
				level: "info",
				message: `"${query.query}": ${results.length} results (cache)`,
				data: { queryId: query.id, provider: cached.provider },
			});
			return {
				queryId: query.id,
				provider: cached.provider,
				fromCache: true,
				resultCount: results.length,
				results,
			};
		}

		const errors: string[] = [];
		for (const provider of this.options.providers) {
			if (this.disabled.has(provider.name)) {
				continue;
			}
			try {
				budget.recordProviderCall();
				// biome-ignore lint/performance/noAwaitInLoops: providers form a fallback chain and are tried one after another
				const raw = await provider.search({
					query: query.query,
					language: query.language,
					region: this.options.region,
					maxResults,
				});
				const trimmed = raw.map((r) => ({
					...r,
					rawContent: r.rawContent?.slice(0, MAX_CACHED_RAW_CHARS),
				}));
				await cache.set<CachedSearch>(
					"search",
					key,
					{ provider: provider.name, results: trimmed },
					CACHE_TTL.search
				);
				const results = toSearchResults(trimmed, query.id, provider.name);
				log.add({
					step: "search",
					level: "info",
					message: `"${query.query}": ${results.length} results (${provider.name})`,
					data: { queryId: query.id, provider: provider.name },
				});
				return {
					queryId: query.id,
					provider: provider.name,
					fromCache: false,
					resultCount: results.length,
					results,
				};
			} catch (error) {
				const message = error instanceof Error ? error.message : String(error);
				errors.push(message);
				if (error instanceof SearchProviderError && error.disablesProvider) {
					this.disabled.set(provider.name, error.kind);
				}
				log.add({
					step: "search",
					level: "warn",
					message: `${provider.name} failed for "${query.query}", trying next provider`,
					data: { queryId: query.id, error: message },
				});
			}
		}

		// Nothing was found, so this search should not count against the run's limit.
		budget.refund(kind);
		const failure =
			errors.length > 0
				? `All search providers failed: ${errors.join(" | ")}`
				: "No search provider is available";
		log.add({
			step: "search",
			level: "error",
			message: `No results for "${query.query}"`,
			data: { error: failure },
		});
		return {
			queryId: query.id,
			fromCache: false,
			resultCount: 0,
			error: failure,
			results: [],
		};
	}
}
