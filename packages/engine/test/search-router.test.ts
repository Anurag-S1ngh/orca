import { describe, expect, test } from "bun:test";
import { Budget, DEFAULT_BUDGET } from "../src/budget";
import { MemoryCache } from "../src/cache";
import { MemoryRunLog } from "../src/run-log";
import type {
	ProviderResult,
	SearchProvider,
	SearchRequest,
} from "../src/search/provider";
import { SearchProviderError } from "../src/search/provider";
import { SearchRouter } from "../src/search/router";
import type { PlannedQuery } from "../src/types";

class FakeProvider implements SearchProvider {
	readonly name: string;
	calls: SearchRequest[] = [];
	private readonly behaviour: () => ProviderResult[];

	constructor(name: string, behaviour: () => ProviderResult[]) {
		this.name = name;
		this.behaviour = behaviour;
	}

	search(request: SearchRequest): Promise<ProviderResult[]> {
		this.calls.push(request);
		try {
			return Promise.resolve(this.behaviour());
		} catch (error) {
			return Promise.reject(error);
		}
	}
}

function query(id: string, text: string): PlannedQuery {
	return { id, goal: "paid_tool", query: text, language: "en", rationale: "" };
}

const someResults = (): ProviderResult[] => [
	{
		url: "https://www.example.com/pricing?utm_source=x",
		title: "Pricing",
		snippet: "€49/month",
	},
	{ url: "https://youtube.com/watch?v=1", title: "Video", snippet: "" },
	{ url: "https://other.com/", title: "Other", snippet: "" },
];

function setup(providers: SearchProvider[], searches = 15) {
	const budget = new Budget({ ...DEFAULT_BUDGET, searches });
	const cache = new MemoryCache();
	const log = new MemoryRunLog();
	const router = new SearchRouter({
		providers,
		cache,
		budget,
		log,
		region: "France",
	});
	return { budget, cache, log, router };
}

describe("SearchRouter", () => {
	test("normalizes URLs and drops blocked domains", async () => {
		const { router } = setup([new FakeProvider("a", someResults)]);
		const outcome = await router.runQuery(query("q01", "agenda kiné prix"));
		expect(outcome.results.map((r) => r.url)).toEqual([
			"https://example.com/pricing",
			"https://other.com/",
		]);
		expect(outcome.results.map((r) => r.rank)).toEqual([0, 1]);
	});

	test("fails over and disables a provider after an auth error", async () => {
		const broken = new FakeProvider("broken", () => {
			throw new SearchProviderError("broken", "auth", "HTTP 401");
		});
		const backup = new FakeProvider("backup", someResults);
		const { router, budget } = setup([broken, backup]);

		const { outcomes } = await router.runQueries([
			query("q01", "one"),
			query("q02", "two"),
		]);
		expect(outcomes.every((o) => o.provider === "backup")).toBe(true);
		expect(broken.calls).toHaveLength(1);
		expect(router.disabledProviders.get("broken")).toBe("auth");
		expect(budget.snapshot().searches).toBe(2);
	});

	test("keeps a provider enabled after a temporary rate limit", async () => {
		const flaky = new FakeProvider("flaky", () => {
			throw new SearchProviderError("flaky", "rate_limit", "HTTP 429");
		});
		const { router } = setup([flaky, new FakeProvider("backup", someResults)]);
		await router.runQueries([query("q01", "one"), query("q02", "two")]);
		expect(flaky.calls).toHaveLength(2);
		expect(router.disabledProviders.size).toBe(0);
	});

	test("serves repeated searches from cache without calling the provider", async () => {
		const provider = new FakeProvider("a", someResults);
		const { router, budget } = setup([provider]);
		await router.runQuery(query("q01", "Same search"));
		const second = await router.runQuery(query("q09", "same search"));
		expect(provider.calls).toHaveLength(1);
		expect(second.fromCache).toBe(true);
		expect(second.results[0]?.queryId).toBe("q09");
		expect(budget.snapshot().cacheHits).toBe(1);
	});

	test("stops at the search budget", async () => {
		const provider = new FakeProvider("a", someResults);
		const { router } = setup([provider], 2);
		const { outcomes } = await router.runQueries([
			query("q01", "one"),
			query("q02", "two"),
			query("q03", "three"),
		]);
		expect(provider.calls).toHaveLength(2);
		expect(outcomes[2]?.error).toContain("budget");
	});

	test("reports a clear error when every provider fails", async () => {
		const { router, log } = setup([
			new FakeProvider("a", () => {
				throw new SearchProviderError("a", "server", "HTTP 500");
			}),
		]);
		const outcome = await router.runQuery(query("q01", "one"));
		expect(outcome.error).toContain("All search providers failed");
		expect(log.events.some((e) => e.level === "error")).toBe(true);
	});

	test("refunds the search budget when every provider fails", async () => {
		const { router, budget } = setup([
			new FakeProvider("a", () => {
				throw new SearchProviderError("a", "blocked", "challenge");
			}),
		]);
		await router.runQueries([query("q01", "one"), query("q02", "two")]);
		expect(budget.snapshot().searches).toBe(0);
		expect(budget.snapshot().providerCalls).toBe(1);
	});
});
