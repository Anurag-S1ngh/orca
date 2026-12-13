import type { Database } from "@orca/db";
import type { EngineEnv } from "@orca/engine";

export interface Context {
	db: Database;
	/** API keys and model settings for the research engine (all optional). */
	engineEnv: EngineEnv;
}
