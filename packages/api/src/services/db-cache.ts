import type { Database } from "@orca/db";
import { cacheEntries } from "@orca/db/schema/index";
import type { Cache } from "@orca/engine";
import { and, eq } from "drizzle-orm";

/**
 * Turso-backed cache. A cache failure must never break a research run, so
 * errors are logged and treated as a cache miss.
 */
export class DbCache implements Cache {
	private readonly db: Database;

	constructor(db: Database) {
		this.db = db;
	}

	async get<T>(namespace: string, key: string): Promise<T | undefined> {
		try {
			const [row] = await this.db
				.select()
				.from(cacheEntries)
				.where(
					and(eq(cacheEntries.namespace, namespace), eq(cacheEntries.key, key))
				)
				.limit(1);
			if (!row || row.expiresAt.getTime() < Date.now()) {
				return;
			}
			return row.value as T;
		} catch (error) {
			console.warn("cache read failed", error);
		}
	}

	async set<T>(
		namespace: string,
		key: string,
		value: T,
		ttlSeconds: number
	): Promise<void> {
		const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
		try {
			await this.db
				.insert(cacheEntries)
				.values({ namespace, key, value, expiresAt })
				.onConflictDoUpdate({
					target: [cacheEntries.namespace, cacheEntries.key],
					set: { value, expiresAt },
				});
		} catch (error) {
			console.warn("cache write failed", error);
		}
	}
}
