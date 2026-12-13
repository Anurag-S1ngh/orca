import type { SearchResult } from "../types";

/** One unique URL, with every planned search that surfaced it. */
export type MergedResult = Omit<SearchResult, "queryId" | "rank"> & {
	queryIds: string[];
	/** Best (lowest) rank across the searches that found it. */
	bestRank: number;
};

/** De-duplicates results by (already normalized) URL. */
export function mergeResults(results: readonly SearchResult[]): MergedResult[] {
	const byUrl = new Map<string, MergedResult>();
	for (const r of results) {
		const existing = byUrl.get(r.url);
		if (!existing) {
			const { queryId, rank, ...rest } = r;
			byUrl.set(r.url, { ...rest, queryIds: [queryId], bestRank: rank });
			continue;
		}
		if (!existing.queryIds.includes(r.queryId)) {
			existing.queryIds.push(r.queryId);
		}
		existing.bestRank = Math.min(existing.bestRank, r.rank);
		existing.rawContent ??= r.rawContent;
		existing.publishedDate ??= r.publishedDate;
		if (!existing.snippet && r.snippet) {
			existing.snippet = r.snippet;
		}
	}
	return [...byUrl.values()];
}

/**
 * Picks which pages to read when there are more results than the page budget.
 * Round-robin across searches in plan order (1st result of every search, then
 * the 2nd, ...), so every goal, including counter-evidence, gets pages,
 * instead of the first few searches using the whole budget.
 */
export function selectPages(
	merged: readonly MergedResult[],
	queryOrder: readonly string[],
	limit: number,
	exclude: ReadonlySet<string> = new Set()
): MergedResult[] {
	const perQuery = new Map<string, MergedResult[]>();
	for (const id of queryOrder) {
		perQuery.set(id, []);
	}
	for (const m of merged) {
		const primary = queryOrder.find((id) => m.queryIds.includes(id));
		if (primary) {
			perQuery.get(primary)?.push(m);
		}
	}
	for (const list of perQuery.values()) {
		list.sort((a, b) => a.bestRank - b.bestRank);
	}

	const selected: MergedResult[] = [];
	const taken = new Set(exclude);
	const longest = Math.max(0, ...[...perQuery.values()].map((l) => l.length));
	for (let round = 0; round < longest && selected.length < limit; round += 1) {
		for (const id of queryOrder) {
			const candidate = perQuery.get(id)?.[round];
			if (candidate && !taken.has(candidate.url)) {
				taken.add(candidate.url);
				selected.push(candidate);
				if (selected.length >= limit) {
					break;
				}
			}
		}
	}
	return selected;
}
