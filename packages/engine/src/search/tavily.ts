import { z } from "zod";
import { lookupRegion } from "../region";
import type { ProviderResult, SearchProvider, SearchRequest } from "./provider";
import {
	errorKindForStatus,
	providerFetch,
	SearchProviderError,
} from "./provider";

const tavilyResponseSchema = z.object({
	results: z.array(
		z.object({
			url: z.string(),
			title: z.string().nullish(),
			content: z.string().nullish(),
			raw_content: z.string().nullish(),
			published_date: z.string().nullish(),
		})
	),
});

/**
 * Tavily search (free plan: 1,000 credits/month, basic search = 1 credit).
 * We ask for the page text in the same call, so most pages need no extra fetch.
 */
export class TavilyProvider implements SearchProvider {
	readonly name = "tavily";
	private readonly apiKey: string;

	constructor(apiKey: string) {
		this.apiKey = apiKey;
	}

	async search(request: SearchRequest): Promise<ProviderResult[]> {
		const country = request.region
			? lookupRegion(request.region)?.country
			: undefined;
		const body: Record<string, unknown> = {
			query: request.query,
			search_depth: "basic",
			max_results: Math.min(request.maxResults, 20),
			include_raw_content: "text",
			include_published_date: true,
			topic: "general",
		};
		if (country) {
			body.country = country;
		}
		if (request.language) {
			body.language = request.language;
		}

		const response = await providerFetch(
			this.name,
			"https://api.tavily.com/search",
			{
				method: "POST",
				headers: {
					Authorization: `Bearer ${this.apiKey}`,
					"Content-Type": "application/json",
				},
				body: JSON.stringify(body),
			}
		);
		if (!response.ok) {
			const detail = (await response.text().catch(() => "")).slice(0, 200);
			throw new SearchProviderError(
				this.name,
				errorKindForStatus(response.status),
				`HTTP ${response.status} ${detail}`
			);
		}

		const parsed = tavilyResponseSchema.safeParse(
			await response.json().catch(() => null)
		);
		if (!parsed.success) {
			throw new SearchProviderError(
				this.name,
				"bad_response",
				"Unexpected response shape"
			);
		}
		return parsed.data.results.map((r) => ({
			url: r.url,
			title: r.title ?? "",
			snippet: r.content ?? "",
			rawContent: r.raw_content ?? undefined,
			publishedDate: r.published_date ?? undefined,
		}));
	}
}
