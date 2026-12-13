import { decodeEntities, stripTags } from "../text/html";
import type { ProviderResult, SearchProvider, SearchRequest } from "./provider";
import {
	errorKindForStatus,
	providerFetch,
	SearchProviderError,
} from "./provider";

const RESULT_LINK =
	/<a\b[^>]*class="[^"]*\bresult__a\b[^"]*"[^>]*>(?<title>[\s\S]*?)<\/a>/giu;
const SNIPPET =
	/<a\b[^>]*class="[^"]*\bresult__snippet\b[^"]*"[^>]*>(?<snippet>[\s\S]*?)<\/a>/iu;
const HREF = /\bhref="(?<href>[^"]+)"/iu;
const DUCKDUCKGO_ORIGIN = "https://duckduckgo.com";
const BOT_CHALLENGE = /anomaly-modal|challenge-form/iu;

/** DuckDuckGo wraps outbound links as //duckduckgo.com/l/?uddg=<encoded url>. */
function unwrapLink(href: string): string | undefined {
	const decoded = decodeEntities(href);
	if (!URL.canParse(decoded, DUCKDUCKGO_ORIGIN)) {
		return;
	}
	const url = new URL(decoded, DUCKDUCKGO_ORIGIN);
	if (!url.hostname.endsWith("duckduckgo.com")) {
		return url.toString();
	}
	if (url.pathname === "/y.js") {
		return; // sponsored result
	}
	return url.searchParams.get("uddg") ?? undefined;
}

export function parseDuckDuckGoHtml(
	html: string,
	maxResults: number
): ProviderResult[] {
	const results: ProviderResult[] = [];
	const matches = [...html.matchAll(RESULT_LINK)];
	for (const [i, match] of matches.entries()) {
		if (results.length >= maxResults) {
			break;
		}
		const [tag] = match;
		const href = HREF.exec(tag)?.groups?.href;
		const url = href ? unwrapLink(href) : undefined;
		if (!url) {
			continue;
		}
		const start = match.index + tag.length;
		const end = matches[i + 1]?.index ?? html.length;
		const snippet = SNIPPET.exec(html.slice(start, end))?.groups?.snippet;
		results.push({
			url,
			title: stripTags(match.groups?.title ?? ""),
			snippet: snippet ? stripTags(snippet) : "",
		});
	}
	return results;
}

/**
 * Keyless last-resort fallback using DuckDuckGo's HTML page. Fragile by
 * nature: it may be blocked from datacenter IPs (including Cloudflare), in
 * which case the router disables it for the rest of the run.
 */
export class DuckDuckGoProvider implements SearchProvider {
	readonly name = "duckduckgo";

	async search(request: SearchRequest): Promise<ProviderResult[]> {
		const response = await providerFetch(
			this.name,
			"https://html.duckduckgo.com/html/",
			{
				method: "POST",
				headers: {
					"Content-Type": "application/x-www-form-urlencoded",
					"User-Agent": "Mozilla/5.0 (compatible; OrcaResearch/0.1)",
					Accept: "text/html",
				},
				body: new URLSearchParams({ q: request.query }).toString(),
			}
		);
		// DuckDuckGo answers 202 with a challenge page when it suspects a bot.
		if (response.status === 202) {
			throw new SearchProviderError(
				this.name,
				"blocked",
				"Bot challenge returned"
			);
		}
		if (!response.ok) {
			throw new SearchProviderError(
				this.name,
				errorKindForStatus(response.status),
				`HTTP ${response.status}`
			);
		}
		const html = await response.text();
		if (BOT_CHALLENGE.test(html)) {
			throw new SearchProviderError(
				this.name,
				"blocked",
				"Bot challenge returned"
			);
		}
		return parseDuckDuckGoHtml(html, request.maxResults);
	}
}
