import { describe, expect, test } from "bun:test";
import { mergeResults, selectPages } from "../src/search/merge";
import { isBlockedDomain, normalizeUrl } from "../src/search/url";
import type { SearchResult } from "../src/types";

describe("normalizeUrl", () => {
	test("removes tracking params, hash, www and trailing slash", () => {
		expect(
			normalizeUrl(
				"https://WWW.Example.com/pricing/?utm_source=x&b=2&a=1&fbclid=z#top"
			)
		).toBe("https://example.com/pricing?a=1&b=2");
	});
	test("rejects non-http URLs and garbage", () => {
		expect(normalizeUrl("mailto:hi@example.com")).toBeUndefined();
		expect(normalizeUrl("not a url")).toBeUndefined();
	});
});

describe("isBlockedDomain", () => {
	test("blocks login-walled and video sites, including subdomains", () => {
		expect(isBlockedDomain("https://fr.linkedin.com/jobs/view/1")).toBe(true);
		expect(isBlockedDomain("https://www.youtube.com/watch?v=1")).toBe(true);
		expect(isBlockedDomain("https://reddit.com/r/physiotherapy")).toBe(false);
	});
});

function result(
	url: string,
	queryId: string,
	rank: number,
	extra: Partial<SearchResult> = {}
): SearchResult {
	return {
		url,
		title: url,
		snippet: "",
		provider: "test",
		queryId,
		rank,
		...extra,
	};
}

describe("mergeResults", () => {
	test("de-duplicates by URL and keeps every query that found it", () => {
		const merged = mergeResults([
			result("https://a.com", "q01", 2),
			result("https://a.com", "q02", 0, { rawContent: "text" }),
			result("https://b.com", "q01", 1),
		]);
		expect(merged).toHaveLength(2);
		const a = merged.find((m) => m.url === "https://a.com");
		expect(a?.queryIds).toEqual(["q01", "q02"]);
		expect(a?.bestRank).toBe(0);
		expect(a?.rawContent).toBe("text");
	});
});

describe("selectPages", () => {
	const merged = mergeResults([
		result("https://a1.com", "q01", 0),
		result("https://a2.com", "q01", 1),
		result("https://a3.com", "q01", 2),
		result("https://b1.com", "q02", 0),
		result("https://c1.com", "q03", 0),
		result("https://c2.com", "q03", 1),
	]);

	test("takes results round-robin across searches so every goal is covered", () => {
		const picked = selectPages(merged, ["q01", "q02", "q03"], 4).map(
			(m) => m.url
		);
		expect(picked).toEqual([
			"https://a1.com",
			"https://b1.com",
			"https://c1.com",
			"https://a2.com",
		]);
	});

	test("skips excluded URLs (already read in an earlier step)", () => {
		const picked = selectPages(
			merged,
			["q01", "q02", "q03"],
			2,
			new Set(["https://a1.com"])
		).map((m) => m.url);
		expect(picked).toEqual(["https://b1.com", "https://c1.com"]);
	});
});
