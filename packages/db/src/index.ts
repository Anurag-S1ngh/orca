import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import type { DatabaseConfig } from "./config";
import { relations } from "./relations";

const NETWORK_RETRIES = 1;

/**
 * Turso closes idle HTTP connections; after a long model call the next query
 * can fail with ECONNRESET, sometimes while the body is being read. The body
 * is buffered here so such failures land inside the retry. Writes are safe to
 * repeat: inserts ignore duplicates and updates are idempotent.
 */
async function fetchWithRetry(
	input: RequestInfo | URL,
	init?: RequestInit
): Promise<Response> {
	for (let attempt = 0; ; attempt += 1) {
		try {
			// A Request body can be read once, so every attempt sends a fresh clone.
			// biome-ignore lint/performance/noAwaitInLoops: a retry must wait for the failed attempt
			const response = await fetch(
				input instanceof Request ? input.clone() : input,
				init
			);
			const body = await response.arrayBuffer();
			return new Response(body, {
				status: response.status,
				statusText: response.statusText,
				headers: response.headers,
			});
		} catch (error) {
			if (attempt >= NETWORK_RETRIES) {
				throw error;
			}
		}
	}
}

export function createDb(env: DatabaseConfig) {
	const client = createClient({
		url: env.DATABASE_URL || "",
		authToken: env.DATABASE_AUTH_TOKEN,
		fetch: fetchWithRetry,
	});

	return drizzle({ client, relations });
}

export type Database = ReturnType<typeof createDb>;
