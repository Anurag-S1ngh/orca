import type { Context as ApiContext } from "@orca/api/context";
import type { EngineEnv } from "@orca/engine";
import type { Context as HonoContext } from "hono";
import { ENV } from "./env.server";
import { getDb } from "./services";

export interface CreateContextOptions {
	context: HonoContext;
}

/** Reads engine settings from the Worker environment (all optional). */
function engineEnv(): EngineEnv {
	return {
		OPENROUTER_API_KEY: ENV.OPENROUTER_API_KEY,
		GOOGLE_API_KEY: ENV.GOOGLE_API_KEY,
		TAVILY_API_KEY: ENV.TAVILY_API_KEY,
		SEARXNG_URL: ENV.SEARXNG_URL,
		ENABLE_DUCKDUCKGO: ENV.ENABLE_DUCKDUCKGO,
		// Local dev only (paid DeepSeek on OpenCode Go). The deployed Worker never has
		// this key: alchemy.run.ts does not bind it, so production stays on free models.
		OPENCODE_GO_API_KEY: (ENV as { OPENCODE_GO_API_KEY?: string })
			.OPENCODE_GO_API_KEY,
	};
}

export function createContext(
	_options: CreateContextOptions
): Promise<ApiContext> {
	return Promise.resolve({ db: getDb(), engineEnv: engineEnv() });
}

export type Context = Awaited<ReturnType<typeof createContext>>;
