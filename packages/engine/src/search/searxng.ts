import { z } from "zod";
import type { ProviderResult, SearchProvider, SearchRequest } from "./provider";
import {
	errorKindForStatus,
	providerFetch,
	SearchProviderError,
} from "./provider";
import { stripTrailingSlash } from "./url";

const searxResponseSchema = z.object({
	results: z.array(
		z.object({
			url: z.string(),
			title: z.string().nullish(),
			content: z.string().nullish(),
			publishedDate: z.string().nullish(),
		})
	),
});

/**
 * Self-hosted SearXNG: free and keyless. The instance must have the JSON
 * output format enabled (`search.formats: [html, json]` in settings.yml).
 */
export class SearxngProvider implements SearchProvider {
	readonly name = "searxng";
	private readonly baseUrl: string;

	constructor(baseUrl: string) {
		this.baseUrl = stripTrailingSlash(baseUrl);
	}

	async search(request: SearchRequest): Promise<ProviderResult[]> {
		const params = new URLSearchParams({ q: request.query, format: "json" });
		if (request.language) {
			params.set("language", request.language);
		}
		const response = await providerFetch(
			this.name,
			`${this.baseUrl}/search?${params}`,
			{
				headers: { Accept: "application/json" },
			}
		);
		if (!response.ok) {
			throw new SearchProviderError(
				this.name,
				errorKindForStatus(response.status),
				`HTTP ${response.status}`
			);
		}
		const parsed = searxResponseSchema.safeParse(
			await response.json().catch(() => null)
		);
		if (!parsed.success) {
			throw new SearchProviderError(
				this.name,
				"bad_response",
				"Unexpected response (is the JSON format enabled on this instance?)"
			);
		}
		return parsed.data.results.slice(0, request.maxResults).map((r) => ({
			url: r.url,
			title: r.title ?? "",
			snippet: r.content ?? "",
			publishedDate: r.publishedDate ?? undefined,
		}));
	}
}
