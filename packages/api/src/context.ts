import type { Database } from "@orca/db";
import type { EngineEnv } from "@orca/engine";

/** The signed-in founder (WorkOS AuthKit). Sign-in is optional. */
export interface SessionUser {
	email: string;
	firstName: string | null;
	id: string;
	lastName: string | null;
	profilePictureUrl: string | null;
}

export interface Context {
	/** Whether the server has WorkOS configured; the UI hides sign-in when false. */
	authEnabled: boolean;
	db: Database;
	/** API keys and model settings for the research engine (all optional). */
	engineEnv: EngineEnv;
	/** Null when nobody is signed in, or sign-in is not configured. */
	user: SessionUser | null;
}
