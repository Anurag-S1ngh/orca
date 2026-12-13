import type { Database } from "@orca/db";
import { createDb } from "@orca/db";
import { ENV } from "./env.server";

export function getDb(): Database {
	return createDb(ENV);
}
