import type { ModelConfig } from "./models/router";
import { DuckDuckGoProvider } from "./search/duckduckgo";
import type { SearchProvider } from "./search/provider";
import { SearxngProvider } from "./search/searxng";
import { TavilyProvider } from "./search/tavily";

/** Environment variables the engine understands. All optional; empty strings count as unset. */
export interface EngineEnv {
	/** Set to "false" to disable the keyless DuckDuckGo fallback. */
	ENABLE_DUCKDUCKGO?: string;
	GOOGLE_API_KEY?: string;
	/** Local dev only (paid). The server context never forwards it. */
	OPENCODE_GO_API_KEY?: string;
	OPENROUTER_API_KEY?: string;
	SEARXNG_URL?: string;
	TAVILY_API_KEY?: string;
}

function value(v: string | undefined): string | undefined {
	const trimmed = v?.trim();
	return trimmed ? trimmed : undefined;
}

export function modelConfigFromEnv(env: EngineEnv): ModelConfig {
	return {
		devOpencodeGoApiKey: value(env.OPENCODE_GO_API_KEY),
		googleApiKey: value(env.GOOGLE_API_KEY),
		openrouterApiKey: value(env.OPENROUTER_API_KEY),
	};
}

/** Provider chain: Tavily -> SearXNG -> DuckDuckGo, each only if configured. */
export function searchProvidersFromEnv(env: EngineEnv): SearchProvider[] {
	const providers: SearchProvider[] = [];
	const tavilyKey = value(env.TAVILY_API_KEY);
	if (tavilyKey) {
		providers.push(new TavilyProvider(tavilyKey));
	}
	const searxUrl = value(env.SEARXNG_URL);
	if (searxUrl) {
		providers.push(new SearxngProvider(searxUrl));
	}
	if (value(env.ENABLE_DUCKDUCKGO)?.toLowerCase() !== "false") {
		providers.push(new DuckDuckGoProvider());
	}
	return providers;
}
