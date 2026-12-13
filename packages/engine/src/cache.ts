/**
 * Small async key-value cache. The server backs it with Turso; the CLI and
 * tests use the in-memory version.
 */
export interface Cache {
	get: <T>(namespace: string, key: string) => Promise<T | undefined>;
	set: <T>(
		namespace: string,
		key: string,
		value: T,
		ttlSeconds: number
	) => Promise<void>;
}

export const CACHE_TTL = {
	/** Search results: a day is fresh enough for market research and makes demo re-runs free. */
	search: 60 * 60 * 24,
	/** Page text changes slowly. */
	page: 60 * 60 * 24 * 7,
} as const;

interface Entry {
	expiresAt: number;
	value: unknown;
}

export class MemoryCache implements Cache {
	private readonly store = new Map<string, Entry>();

	get<T>(namespace: string, key: string): Promise<T | undefined> {
		const entry = this.store.get(`${namespace}:${key}`);
		if (!entry || entry.expiresAt < Date.now()) {
			return Promise.resolve(undefined);
		}
		return Promise.resolve(entry.value as T);
	}

	set<T>(
		namespace: string,
		key: string,
		value: T,
		ttlSeconds: number
	): Promise<void> {
		this.store.set(`${namespace}:${key}`, {
			value,
			expiresAt: Date.now() + ttlSeconds * 1000,
		});
		return Promise.resolve();
	}
}

/** SHA-256 hex digest; works in Workers, Bun and browsers. */
export async function hashKey(input: string): Promise<string> {
	const bytes = new TextEncoder().encode(input);
	const digest = await crypto.subtle.digest("SHA-256", bytes);
	return Array.from(new Uint8Array(digest), (b) =>
		b.toString(16).padStart(2, "0")
	).join("");
}
