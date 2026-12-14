import {
	index,
	integer,
	primaryKey,
	sqliteTable,
	text,
} from "drizzle-orm/sqlite-core";

/**
 * Generic key-value cache (search results, page texts). Makes repeated runs
 * and demo replays free and fast.
 */
export const cacheEntries = sqliteTable(
	"cache_entries",
	{
		namespace: text().notNull(),
		key: text().notNull(),
		value: text({ mode: "json" }).notNull(),
		expiresAt: integer({ mode: "timestamp_ms" }).notNull(),
	},
	(t) => [
		primaryKey({ columns: [t.namespace, t.key] }),
		index("cache_entries_expires_idx").on(t.expiresAt),
	]
);

/**
 * One research run. JSON columns are validated with the engine's Zod schemas
 * when read, so this package does not depend on the engine.
 */
export const runs = sqliteTable(
	"runs",
	{
		id: text().primaryKey(),
		/** WorkOS user ID when the founder was signed in; null for anonymous runs. */
		userId: text(),
		/** planned -> searched -> read (later phases add more). */
		status: text().notNull(),
		input: text({ mode: "json" }).notNull(),
		plan: text({ mode: "json" }),
		usage: text({ mode: "json" }).notNull(),
		/** Step bookkeeping, e.g. which planned searches already ran. */
		progress: text({ mode: "json" }).notNull(),
		createdAt: integer({ mode: "timestamp_ms" }).notNull(),
		updatedAt: integer({ mode: "timestamp_ms" }).notNull(),
	},
	(t) => [index("runs_user_created_idx").on(t.userId, t.createdAt)]
);

/** Every search result of a run (one row per URL per search that found it). */
export const runResults = sqliteTable(
	"run_results",
	{
		runId: text()
			.notNull()
			.references(() => runs.id, { onDelete: "cascade" }),
		queryId: text().notNull(),
		url: text().notNull(),
		title: text().notNull(),
		snippet: text().notNull(),
		provider: text().notNull(),
		rank: integer().notNull(),
		rawContent: text(),
		publishedDate: text(),
	},
	(t) => [primaryKey({ columns: [t.runId, t.queryId, t.url] })]
);

/** Pages the agent tried to read, with their text or the reason they failed. */
export const runPages = sqliteTable(
	"run_pages",
	{
		runId: text()
			.notNull()
			.references(() => runs.id, { onDelete: "cascade" }),
		url: text().notNull(),
		/** "ok" or "failed" */
		status: text().notNull(),
		title: text(),
		text: text(),
		source: text(),
		truncated: integer({ mode: "boolean" }),
		queryIds: text({ mode: "json" }).notNull(),
		publishedDate: text(),
		failureReason: text(),
	},
	(t) => [primaryKey({ columns: [t.runId, t.url] })]
);

/** Append-only run log: live progress, debugging, AI Disclosure numbers. */
export const runEvents = sqliteTable(
	"run_events",
	{
		id: integer().primaryKey({ autoIncrement: true }),
		runId: text()
			.notNull()
			.references(() => runs.id, { onDelete: "cascade" }),
		at: text().notNull(),
		step: text().notNull(),
		level: text().notNull(),
		message: text().notNull(),
		data: text({ mode: "json" }),
	},
	(t) => [index("run_events_run_idx").on(t.runId)]
);

/** Checked evidence of a run. Quote and strength come from code, not the model. */
export const runEvidence = sqliteTable(
	"run_evidence",
	{
		runId: text()
			.notNull()
			.references(() => runs.id, { onDelete: "cascade" }),
		id: text().notNull(),
		url: text().notNull(),
		quote: text().notNull(),
		sourceType: text().notNull(),
		spendBox: text().notNull(),
		stance: text().notNull(),
		aboutTargetCustomer: integer({ mode: "boolean" }).notNull(),
		segment: text(),
		price: text({ mode: "json" }),
		strength: text().notNull(),
		publishedDate: text(),
		queryIds: text({ mode: "json" }).notNull(),
		/** The founder's review: "relevant", "not_relevant" or null (not reviewed yet). */
		founderVote: text(),
	},
	(t) => [primaryKey({ columns: [t.runId, t.id] })]
);
