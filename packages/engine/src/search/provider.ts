export interface SearchRequest {
	/** ISO 639-1 language of the query, used as a ranking hint. */
	language?: string;
	maxResults: number;
	query: string;
	/** Region name as typed by the founder, e.g. "France". */
	region?: string;
}

export interface ProviderResult {
	publishedDate?: string;
	rawContent?: string;
	snippet: string;
	title: string;
	url: string;
}

export interface SearchProvider {
	readonly name: string;
	search: (request: SearchRequest) => Promise<ProviderResult[]>;
}

/**
 * - rate_limit / network / server: temporary, try the next provider now and this one again later.
 * - auth / quota / blocked: this provider is unusable for the rest of the run.
 */
export type SearchErrorKind =
	| "rate_limit"
	| "network"
	| "server"
	| "auth"
	| "quota"
	| "blocked"
	| "bad_response";

export class SearchProviderError extends Error {
	readonly provider: string;
	readonly kind: SearchErrorKind;

	constructor(
		provider: string,
		kind: SearchErrorKind,
		message: string,
		options?: { cause?: unknown }
	) {
		super(`${provider}: ${message}`, options);
		this.name = "SearchProviderError";
		this.provider = provider;
		this.kind = kind;
	}

	/** Whether the provider should be skipped for the rest of the run. */
	get disablesProvider(): boolean {
		return (
			this.kind === "auth" || this.kind === "quota" || this.kind === "blocked"
		);
	}
}

export function errorKindForStatus(status: number): SearchErrorKind {
	if (status === 401 || status === 403) {
		return "auth";
	}
	if (status === 429) {
		return "rate_limit";
	}
	if (status === 402 || status === 432 || status === 433) {
		return "quota";
	}
	if (status >= 500) {
		return "server";
	}
	return "bad_response";
}

export const SEARCH_TIMEOUT_MS = 15_000;

/** fetch with a timeout that maps network failures to SearchProviderError. */
export async function providerFetch(
	provider: string,
	url: string,
	init: RequestInit
): Promise<Response> {
	try {
		return await fetch(url, {
			...init,
			signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
		});
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		// biome-ignore lint/style/useErrorCause: the cause is forwarded through the options argument
		throw new SearchProviderError(provider, "network", message, {
			cause: error,
		});
	}
}
