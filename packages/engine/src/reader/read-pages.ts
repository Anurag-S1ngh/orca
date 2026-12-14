import type { Budget } from "../budget";
import type { Cache } from "../cache";
import { CACHE_TTL, hashKey } from "../cache";
import type { RunLog } from "../run-log";
import type { MergedResult } from "../search/merge";
import { cleanText, htmlToText } from "../text/html";
import type { PageFailure, PageText } from "../types";
import { mapWithConcurrency } from "../util/concurrency";

/** Below this, a page is usually a cookie wall, a login page or JS-rendered. */
export const MIN_PAGE_CHARS = 300;
const FETCH_TIMEOUT_MS = 10_000;
/** Stop downloading after this many bytes. */
const MAX_DOWNLOAD_BYTES = 1_500_000;
/** Only this much HTML is parsed, to stay within Workers CPU limits. */
const MAX_PARSE_CHARS = 600_000;
const PDF_URL = /\.pdf(?:$|\?)/iu;
const READABLE_TYPE = /text\/html|application\/xhtml|text\/plain/iu;
const PLAIN_TEXT_TYPE = /text\/plain/iu;

type CachedPage = Pick<PageText, "title" | "text" | "source">;

export class PageReadError extends Error {
	constructor(message: string, options?: { cause?: unknown }) {
		super(message, options);
		this.name = "PageReadError";
	}
}

async function readBodyCapped(
	response: Response,
	maxBytes: number
): Promise<string> {
	if (!response.body) {
		return "";
	}
	const reader = response.body.getReader();
	const decoder = new TextDecoder();
	let received = 0;
	let out = "";
	while (received < maxBytes) {
		// biome-ignore lint/performance/noAwaitInLoops: stream chunks must be read one after another
		const { done, value } = await reader.read();
		if (done) {
			break;
		}
		received += value.byteLength;
		out += decoder.decode(value, { stream: true });
	}
	await reader.cancel().catch(() => undefined);
	return out + decoder.decode();
}

/** Downloads a page and returns its readable text. Throws PageReadError with a human-readable reason. */
export async function fetchPageText(
	url: string,
	fetchImpl: typeof fetch = fetch
): Promise<{ title: string; text: string }> {
	if (PDF_URL.test(url)) {
		throw new PageReadError("PDF files are not supported yet");
	}
	let response: Response;
	try {
		response = await fetchImpl(url, {
			headers: {
				"User-Agent":
					"Mozilla/5.0 (compatible; OrcaResearch/0.1; market research for founders)",
				Accept: "text/html,application/xhtml+xml,text/plain;q=0.9",
				"Accept-Language": "en;q=0.8,*;q=0.5",
			},
			redirect: "follow",
			signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
		});
	} catch (error) {
		const isTimeout =
			error instanceof Error &&
			(error.name === "TimeoutError" || error.name === "AbortError");
		throw new PageReadError(
			isTimeout ? "Page took too long to load" : "Page could not be opened",
			{ cause: error }
		);
	}
	if (!response.ok) {
		throw new PageReadError(`Website answered HTTP ${response.status}`);
	}
	const type = response.headers.get("content-type") ?? "";
	if (type && !READABLE_TYPE.test(type)) {
		throw new PageReadError(`Unsupported content type (${type.split(";")[0]})`);
	}
	const body = (await readBodyCapped(response, MAX_DOWNLOAD_BYTES)).slice(
		0,
		MAX_PARSE_CHARS
	);
	if (PLAIN_TEXT_TYPE.test(type)) {
		return { title: "", text: cleanText(body) };
	}
	return htmlToText(body);
}

export interface ReadPagesOptions {
	budget: Budget;
	cache: Cache;
	concurrency?: number;
	fetchImpl?: typeof fetch;
	log: RunLog;
	/** Which page budget to draw from; counter-searches have their own. */
	resource?: "pages" | "counterPages";
	targets: readonly MergedResult[];
}

/**
 * Turns selected search results into clean page texts. Uses, in order:
 * page cache -> text returned by the search provider -> our own fetch.
 * Every failure is recorded with a reason the founder can read.
 */
export async function readPages(
	options: ReadPagesOptions
): Promise<{ pages: PageText[]; failures: PageFailure[] }> {
	const { budget, cache, log } = options;
	const resource = options.resource ?? "pages";
	const maxChars = budget.limits.maxCharsPerPage;
	const pages: PageText[] = [];
	const failures: PageFailure[] = [];

	const targets: MergedResult[] = [];
	for (const t of options.targets) {
		if (!budget.canUse(resource)) {
			failures.push({
				url: t.url,
				reason: `Page budget used up (${budget.limits[resource]} per run)`,
			});
			continue;
		}
		budget.use(resource);
		targets.push(t);
	}

	await mapWithConcurrency(
		targets,
		options.concurrency ?? 6,
		async (target) => {
			const key = await hashKey(target.url);
			const toPage = (p: CachedPage): PageText => ({
				url: target.url,
				title: p.title || target.title,
				text: p.text.slice(0, maxChars),
				source: p.source,
				truncated: p.text.length > maxChars,
				queryIds: target.queryIds,
				publishedDate: target.publishedDate,
			});

			const cached = await cache.get<CachedPage>("page", key);
			if (cached) {
				budget.recordCacheHit();
				pages.push(toPage(cached));
				return;
			}

			const providerText = target.rawContent
				? cleanText(target.rawContent)
				: "";
			if (providerText.length >= MIN_PAGE_CHARS) {
				const page: CachedPage = {
					title: target.title,
					text: providerText,
					source: "search_provider",
				};
				await cache.set("page", key, page, CACHE_TTL.page);
				pages.push(toPage(page));
				return;
			}

			try {
				const { title, text } = await fetchPageText(
					target.url,
					options.fetchImpl
				);
				if (text.length < MIN_PAGE_CHARS) {
					throw new PageReadError(
						"Too little readable text (login wall, cookie wall or JavaScript-only page)"
					);
				}
				const page: CachedPage = { title, text, source: "fetched" };
				await cache.set("page", key, page, CACHE_TTL.page);
				pages.push(toPage(page));
			} catch (error) {
				const reason =
					error instanceof PageReadError
						? error.message
						: "Unexpected error while reading the page";
				failures.push({ url: target.url, reason });
			}
		}
	);

	log.add({
		step: "read",
		level: failures.length > 0 ? "warn" : "info",
		message: `Read ${pages.length} pages, ${failures.length} could not be opened`,
		data: { failures: failures.slice(0, 20) },
	});

	// Keep a stable order (by target order) for reproducible runs.
	const order = new Map(options.targets.map((t, i) => [t.url, i]));
	pages.sort((a, b) => (order.get(a.url) ?? 0) - (order.get(b.url) ?? 0));
	return { pages, failures };
}
