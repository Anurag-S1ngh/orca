import { describe, expect, test } from "bun:test";
import { Budget, DEFAULT_BUDGET } from "../src/budget";
import { MemoryCache } from "../src/cache";
import { readPages } from "../src/reader/read-pages";
import { MemoryRunLog } from "../src/run-log";
import type { MergedResult } from "../src/search/merge";

const longText =
	"Clinics pay between 30 and 120 euros per month for booking software. ".repeat(
		10
	);

function target(url: string, extra: Partial<MergedResult> = {}): MergedResult {
	return {
		url,
		title: "Title",
		snippet: "",
		provider: "test",
		queryIds: ["q01"],
		bestRank: 0,
		...extra,
	};
}

function htmlResponse(body: string, init: ResponseInit = {}): Response {
	return new Response(body, {
		status: 200,
		headers: { "content-type": "text/html; charset=utf-8" },
		...init,
	});
}

function mockFetch(
	routes: Record<string, () => Response | Promise<Response>>
): typeof fetch {
	const impl = (input: RequestInfo | URL) => {
		const url = typeof input === "string" ? input : input.toString();
		const route = routes[url];
		return route
			? Promise.resolve(route())
			: Promise.reject(new TypeError("network down"));
	};
	return impl as typeof fetch;
}

describe("readPages", () => {
	test("uses text from the search provider without fetching", async () => {
		let fetched = 0;
		const { pages, failures } = await readPages({
			targets: [target("https://a.com", { rawContent: longText })],
			budget: new Budget(DEFAULT_BUDGET),
			cache: new MemoryCache(),
			log: new MemoryRunLog(),
			fetchImpl: (() => {
				fetched += 1;
				return Promise.reject(new Error("should not fetch"));
			}) as unknown as typeof fetch,
		});
		expect(fetched).toBe(0);
		expect(failures).toEqual([]);
		expect(pages[0]?.source).toBe("search_provider");
	});

	test("fetches and cleans HTML when the provider gave no text", async () => {
		const { pages } = await readPages({
			targets: [target("https://b.com")],
			budget: new Budget(DEFAULT_BUDGET),
			cache: new MemoryCache(),
			log: new MemoryRunLog(),
			fetchImpl: mockFetch({
				"https://b.com": () =>
					htmlResponse(
						`<title>B</title><body><p>${longText}</p><script>x()</script></body>`
					),
			}),
		});
		expect(pages[0]?.source).toBe("fetched");
		expect(pages[0]?.title).toBe("B");
		expect(pages[0]?.text).not.toContain("x()");
	});

	test("records readable reasons for failures", async () => {
		const { pages, failures } = await readPages({
			targets: [
				target("https://down.com"),
				target("https://404.com"),
				target("https://thin.com"),
				target("https://file.com/report.pdf"),
				target("https://image.com"),
			],
			budget: new Budget(DEFAULT_BUDGET),
			cache: new MemoryCache(),
			log: new MemoryRunLog(),
			fetchImpl: mockFetch({
				"https://404.com": () => htmlResponse("nope", { status: 404 }),
				"https://thin.com": () =>
					htmlResponse("<body>Please enable JavaScript</body>"),
				"https://image.com": () =>
					new Response("x", { headers: { "content-type": "image/png" } }),
			}),
		});
		expect(pages).toEqual([]);
		const reasons = Object.fromEntries(failures.map((f) => [f.url, f.reason]));
		expect(reasons["https://down.com"]).toBe("Page could not be opened");
		expect(reasons["https://404.com"]).toBe("Website answered HTTP 404");
		expect(reasons["https://thin.com"]).toContain("Too little readable text");
		expect(reasons["https://file.com/report.pdf"]).toContain("PDF");
		expect(reasons["https://image.com"]).toContain("Unsupported content type");
	});

	test("truncates long pages and respects the page budget", async () => {
		const budget = new Budget({
			...DEFAULT_BUDGET,
			pages: 1,
			maxCharsPerPage: 100,
		});
		const { pages, failures } = await readPages({
			targets: [
				target("https://a.com", { rawContent: longText }),
				target("https://b.com", { rawContent: longText }),
			],
			budget,
			cache: new MemoryCache(),
			log: new MemoryRunLog(),
		});
		expect(pages).toHaveLength(1);
		expect(pages[0]?.text).toHaveLength(100);
		expect(pages[0]?.truncated).toBe(true);
		expect(failures[0]?.reason).toContain("budget");
	});

	test("serves the second read of a page from cache", async () => {
		const cache = new MemoryCache();
		let calls = 0;
		const fetchImpl = mockFetch({
			"https://c.com": () => {
				calls += 1;
				return htmlResponse(`<p>${longText}</p>`);
			},
		});
		const opts = {
			targets: [target("https://c.com")],
			cache,
			log: new MemoryRunLog(),
			fetchImpl,
		};
		await readPages({ ...opts, budget: new Budget(DEFAULT_BUDGET) });
		const budget = new Budget(DEFAULT_BUDGET);
		const { pages } = await readPages({ ...opts, budget });
		expect(calls).toBe(1);
		expect(pages).toHaveLength(1);
		expect(budget.snapshot().cacheHits).toBe(1);
	});
});
