import type { Database } from "@orca/db";
import {
	runEvents,
	runEvidence,
	runPages,
	runResults,
	runs,
} from "@orca/db/schema/index";
import type { PageText, SearchResult } from "@orca/engine";
import {
	BATCH_CONCURRENCY,
	Budget,
	budgetUsageSchema,
	buildCandidates,
	computeHeadline,
	DEFAULT_BUDGET,
	PAGES_PER_CALL as EXTRACT_PAGES_PER_BATCH,
	evidenceSchema,
	extractEvidence,
	mergeResults,
	modelConfigFromEnv,
	planCounterQueries,
	planQueries,
	queryPlanSchema,
	readPages,
	researchInputSchema,
	SearchRouter,
	searchProvidersFromEnv,
	selectPages,
	synthesisSchema,
	synthesize,
} from "@orca/engine";
import { ORPCError } from "@orpc/server";
import type { SQL } from "drizzle-orm";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { publicProcedure } from "../index";
import { DbCache } from "../services/db-cache";
import { DbRunLog } from "../services/db-run-log";

/** Searches per call: small enough to finish well within a Worker request. */
const SEARCHES_PER_CALL = 5;
const PAGES_PER_CALL = 8;
const MAX_STORED_RAW_CHARS = 20_000;
const INSERT_CHUNK = 25;
const EVENTS_RETURNED = 200;
const MY_RUNS_LIMIT = 50;

const decisionSchema = z.object({
	choice: z.enum(["go", "change_target", "stop"]),
	reason: z.string().trim().min(10).max(2000),
	changeMyMind: z.string().trim().min(10).max(2000),
	/** The customer group the founder chooses to focus on. */
	target: z.string().trim().max(200).optional(),
	/** The founder's own market maths: customers x share x monthly price x 12. */
	marketMaths: z
		.object({
			customers: z.number().int().positive(),
			sharePercent: z.number().positive().max(100),
			monthlyPrice: z.number().positive(),
			currency: z.string().trim().min(1).max(10),
		})
		.optional(),
	decidedAt: z.string(),
});

const progressSchema = z.object({
	searchedQueryIds: z.array(z.string()),
	extractedUrls: z.array(z.string()).default([]),
	/** Pages whose extraction failed in every model; skipped, can be retried later. */
	failedExtractUrls: z.array(z.string()).default([]),
	rejectedQuotes: z.number().int().default(0),
	/** Competitors, gaps and devil's advocate; every sentence cites a quote. */
	synthesis: synthesisSchema.optional(),
	/** Final checkpoint: the founder's decision. The agent never fills this in. */
	decision: decisionSchema.optional(),
});
type Progress = z.infer<typeof progressSchema>;

/**
 * Updates only the given keys of the run's progress JSON, inside the database.
 * Steps can overlap (the summary is written while the founder decides, "Search
 * harder" runs while they vote), so writing back a whole progress object read
 * earlier would silently drop what another step saved in the meantime.
 */
function patchProgress(patch: Partial<Progress>): SQL {
	let expression = sql`coalesce(${runs.progress}, '{}')`;
	for (const [key, value] of Object.entries(patch)) {
		if (value !== undefined) {
			expression = sql`json_set(${expression}, ${`$.${key}`}, json(${JSON.stringify(value)}))`;
		}
	}
	return expression;
}

/** A pipeline step's next status, except that a decided run stays decided. */
function nextStatus(status: string): SQL {
	return sql`case when ${runs.status} = 'decided' then 'decided' else ${status} end`;
}

const voteSchema = z.enum(["relevant", "not_relevant"]).nullable();

/** DB row -> engine evidence with the founder's vote; JSON columns are validated here. */
function toVotedEvidence(row: typeof runEvidence.$inferSelect) {
	return {
		...evidenceSchema.parse({
			...row,
			segment: row.segment ?? undefined,
			price: row.price ?? undefined,
			publishedDate: row.publishedDate ?? undefined,
		}),
		founderVote: voteSchema.parse(row.founderVote),
	};
}

function saveResults(db: Database, runId: string, results: SearchResult[]) {
	return insertChunked(results, (chunk) =>
		db
			.insert(runResults)
			.values(
				chunk.map((r) => ({
					runId,
					queryId: r.queryId,
					url: r.url,
					title: r.title,
					snippet: r.snippet,
					provider: r.provider,
					rank: r.rank,
					rawContent: r.rawContent?.slice(0, MAX_STORED_RAW_CHARS) ?? null,
					publishedDate: r.publishedDate ?? null,
				}))
			)
			.onConflictDoNothing()
	);
}

const runIdInput = z.object({ runId: z.string().uuid() });

async function loadRun(db: Database, runId: string) {
	const [row] = await db.select().from(runs).where(eq(runs.id, runId)).limit(1);
	if (!row) {
		throw new ORPCError("NOT_FOUND", { message: "Research run not found" });
	}
	const plan = queryPlanSchema.safeParse(row.plan);
	if (!plan.success) {
		throw new ORPCError("CONFLICT", {
			message: "This run has no search plan yet",
		});
	}
	return {
		row,
		input: researchInputSchema.parse(row.input),
		plan: plan.data,
		usage: budgetUsageSchema.parse(row.usage),
		progress: progressSchema.parse(row.progress),
	};
}

async function insertChunked<T>(
	items: T[],
	insert: (chunk: T[]) => Promise<unknown>
) {
	for (let i = 0; i < items.length; i += INSERT_CHUNK) {
		// biome-ignore lint/performance/noAwaitInLoops: chunks are written in order to stay under SQLite's parameter limit
		await insert(items.slice(i, i + INSERT_CHUNK));
	}
}

export const researchRouter = {
	/** Step 1: create a run and plan the searches. */
	start: publicProcedure
		.input(researchInputSchema)
		.handler(async ({ input, context }) => {
			// New runs spend search credits and model quota, so they need an account.
			// Servers without WorkOS keys (sign-in switched off) keep working without one.
			if (context.authEnabled && !context.user) {
				throw new ORPCError("UNAUTHORIZED", {
					message: "Sign in to start a research run",
				});
			}
			const { db, engineEnv } = context;
			const budget = new Budget(DEFAULT_BUDGET);
			const log = new DbRunLog();
			const plan = await planQueries({
				input,
				candidates: buildCandidates(modelConfigFromEnv(engineEnv)),
				budget,
				log,
			});

			const runId = crypto.randomUUID();
			const now = new Date();
			const progress: Progress = {
				searchedQueryIds: [],
				extractedUrls: [],
				failedExtractUrls: [],
				rejectedQuotes: 0,
			};
			await db.insert(runs).values({
				id: runId,
				userId: context.user?.id ?? null,
				status: "planned",
				input,
				plan,
				usage: budget.snapshot(),
				progress,
				createdAt: now,
				updatedAt: now,
			});
			await log.flush(db, runId);

			return { runId, plan, usage: budget.snapshot(), limits: budget.limits };
		}),

	/** The signed-in founder's runs, newest first. Runs stay readable by link either way. */
	mine: publicProcedure.handler(async ({ context }) => {
		if (!context.user) {
			throw new ORPCError("UNAUTHORIZED", {
				message: "Sign in to see your research",
			});
		}
		const rows = await context.db
			.select({
				id: runs.id,
				status: runs.status,
				input: runs.input,
				progress: runs.progress,
				createdAt: runs.createdAt,
			})
			.from(runs)
			.where(eq(runs.userId, context.user.id))
			.orderBy(desc(runs.createdAt))
			.limit(MY_RUNS_LIMIT);
		return rows.map((row) => {
			const input = researchInputSchema.parse(row.input);
			const progress = progressSchema.parse(row.progress);
			return {
				runId: row.id,
				idea: input.idea,
				region: input.region,
				targetCustomer: input.targetCustomer,
				status: row.status,
				decision: progress.decision?.choice ?? null,
				createdAt: row.createdAt.toISOString(),
			};
		});
	}),

	/** Step 2: run the next batch of planned searches. Call until `remaining` is 0. */
	search: publicProcedure
		.input(
			runIdInput.extend({
				queryIds: z.array(z.string()).max(SEARCHES_PER_CALL).optional(),
			})
		)
		.handler(async ({ input, context }) => {
			const { db, engineEnv } = context;
			const run = await loadRun(db, input.runId);
			const done = new Set(run.progress.searchedQueryIds);
			const pending = run.plan.queries.filter((q) => !done.has(q.id));
			const batch = input.queryIds
				? pending.filter((q) => input.queryIds?.includes(q.id))
				: pending.slice(0, SEARCHES_PER_CALL);

			const budget = new Budget(DEFAULT_BUDGET, run.usage);
			const log = new DbRunLog();
			const router = new SearchRouter({
				providers: searchProvidersFromEnv(engineEnv),
				cache: new DbCache(db),
				budget,
				log,
				region: run.input.region,
			});
			const { results, outcomes } = await router.runQueries(batch);

			await saveResults(db, input.runId, results);

			const searchedQueryIds = [...done, ...batch.map((q) => q.id)];
			const remaining = run.plan.queries.length - searchedQueryIds.length;
			await db
				.update(runs)
				.set({
					status: nextStatus(remaining === 0 ? "searched" : "searching"),
					usage: budget.snapshot(),
					progress: patchProgress({ searchedQueryIds }),
					updatedAt: new Date(),
				})
				.where(eq(runs.id, input.runId));
			await log.flush(db, input.runId);

			return { outcomes, remaining, usage: budget.snapshot() };
		}),

	/** Step 3: read the next batch of pages. Call until `remaining` is 0. */
	read: publicProcedure
		.input(
			runIdInput.extend({
				max: z.number().int().min(1).max(10).default(PAGES_PER_CALL),
			})
		)
		.handler(async ({ input, context }) => {
			const { db } = context;
			const run = await loadRun(db, input.runId);
			const budget = new Budget(DEFAULT_BUDGET, run.usage);
			const log = new DbRunLog();

			const resultRows = await db
				.select()
				.from(runResults)
				.where(eq(runResults.runId, input.runId));
			const attempted = await db
				.select({ url: runPages.url })
				.from(runPages)
				.where(eq(runPages.runId, input.runId));
			// Counter-searches only run after the main pages are read, so once they
			// exist, reading means reading their pages (also after a reload).
			const counter = run.plan.queries.some((q) => q.counter);
			const resource = counter ? "counterPages" : "pages";
			const queryOrder = run.plan.queries
				.filter((q) => Boolean(q.counter) === counter)
				.map((q) => q.id);
			const inScope = new Set(queryOrder);
			const merged = mergeResults(
				resultRows.map((r) => ({
					...r,
					rawContent: r.rawContent ?? undefined,
					publishedDate: r.publishedDate ?? undefined,
				}))
			).filter((m) => m.queryIds.some((id) => inScope.has(id)));
			const exclude = new Set(attempted.map((a) => a.url));
			const budgetLeft = budget.remaining(resource);
			const targets = selectPages(
				merged,
				queryOrder,
				Math.min(input.max, budgetLeft),
				exclude
			);

			const { pages, failures } = await readPages({
				targets,
				budget,
				cache: new DbCache(db),
				log,
				resource,
			});
			const queryIdsByUrl = new Map(targets.map((t) => [t.url, t.queryIds]));
			const rows = [
				...pages.map((p) => ({
					runId: input.runId,
					url: p.url,
					status: "ok",
					title: p.title,
					text: p.text,
					source: p.source,
					truncated: p.truncated,
					queryIds: p.queryIds,
					publishedDate: p.publishedDate ?? null,
					failureReason: null,
				})),
				...failures.map((f) => ({
					runId: input.runId,
					url: f.url,
					status: "failed",
					title: null,
					text: null,
					source: null,
					truncated: null,
					queryIds: queryIdsByUrl.get(f.url) ?? [],
					publishedDate: null,
					failureReason: f.reason,
				})),
			];
			await insertChunked(rows, (chunk) =>
				db.insert(runPages).values(chunk).onConflictDoNothing()
			);

			const unread = merged.filter(
				(m) => !(exclude.has(m.url) || queryIdsByUrl.has(m.url))
			).length;
			const remaining = Math.min(unread, budget.remaining(resource));
			await db
				.update(runs)
				.set({
					status: nextStatus(remaining === 0 ? "read" : "reading"),
					usage: budget.snapshot(),
					updatedAt: new Date(),
				})
				.where(eq(runs.id, input.runId));
			await log.flush(db, input.runId);

			return {
				pages: pages.map((p) => ({
					url: p.url,
					title: p.title,
					source: p.source,
					chars: p.text.length,
					truncated: p.truncated,
					queryIds: p.queryIds,
				})),
				failures,
				remaining,
				usage: budget.snapshot(),
			};
		}),

	/**
	 * Checkpoint: "Search harder against this idea". Plans and runs up to 5
	 * extra counter-searches; then read and extract as usual.
	 */
	counterSearch: publicProcedure
		.input(runIdInput)
		.handler(async ({ input, context }) => {
			const { db, engineEnv } = context;
			const run = await loadRun(db, input.runId);
			if (run.plan.queries.some((q) => q.counter)) {
				throw new ORPCError("CONFLICT", {
					message: "This run already searched harder against the idea",
				});
			}
			const budget = new Budget(DEFAULT_BUDGET, run.usage);
			const log = new DbRunLog();
			const added = await planCounterQueries({
				input: run.input,
				existing: run.plan.queries,
				candidates: buildCandidates(modelConfigFromEnv(engineEnv)),
				budget,
				log,
			});
			const router = new SearchRouter({
				providers: searchProvidersFromEnv(engineEnv),
				cache: new DbCache(db),
				budget,
				log,
				region: run.input.region,
			});
			const { results, outcomes } = await router.runQueries(
				added,
				"counterSearches"
			);
			await saveResults(db, input.runId, results);

			await db
				.update(runs)
				.set({
					status: nextStatus("reading"),
					plan: { ...run.plan, queries: [...run.plan.queries, ...added] },
					usage: budget.snapshot(),
					progress: patchProgress({
						searchedQueryIds: [
							...run.progress.searchedQueryIds,
							...added.map((q) => q.id),
						],
					}),
					updatedAt: new Date(),
				})
				.where(eq(runs.id, input.runId));
			await log.flush(db, input.runId);
			return { added, outcomes, usage: budget.snapshot() };
		}),

	/** Step 4: extract checked evidence from the next batch of pages. Call until `remaining` is 0. */
	extract: publicProcedure
		.input(
			runIdInput.extend({
				/** Put pages whose extraction failed (busy models) back in the queue. */
				retryFailed: z.boolean().default(false),
			})
		)
		.handler(async ({ input, context }) => {
			const { db, engineEnv } = context;
			const run = await loadRun(db, input.runId);
			if (input.retryFailed) {
				run.progress.failedExtractUrls = [];
			}
			const budget = new Budget(DEFAULT_BUDGET, run.usage);
			const log = new DbRunLog();

			const done = new Set([
				...run.progress.extractedUrls,
				...run.progress.failedExtractUrls,
			]);
			const okPages = await db
				.select()
				.from(runPages)
				.where(and(eq(runPages.runId, input.runId), eq(runPages.status, "ok")))
				.orderBy(asc(runPages.url));
			const pending = okPages.filter((p) => !done.has(p.url));
			const batch: PageText[] = pending
				.slice(0, EXTRACT_PAGES_PER_BATCH * BATCH_CONCURRENCY)
				.map((p) => ({
					url: p.url,
					title: p.title ?? "",
					text: p.text ?? "",
					source: p.source === "fetched" ? "fetched" : "search_provider",
					truncated: p.truncated ?? false,
					queryIds: z.array(z.string()).parse(p.queryIds),
					publishedDate: p.publishedDate ?? undefined,
				}));

			const result = await extractEvidence({
				pages: batch,
				input: run.input,
				candidates: buildCandidates(modelConfigFromEnv(engineEnv)),
				budget,
				log,
			});
			await insertChunked(result.evidence, (chunk) =>
				db
					.insert(runEvidence)
					.values(
						chunk.map((e) => ({
							...e,
							runId: input.runId,
							segment: e.segment ?? null,
							price: e.price ?? null,
							publishedDate: e.publishedDate ?? null,
						}))
					)
					.onConflictDoNothing()
			);

			const failed = new Set(result.failedUrls);
			const progress: Partial<Progress> = {
				extractedUrls: [
					...run.progress.extractedUrls,
					...batch.filter((p) => !failed.has(p.url)).map((p) => p.url),
				],
				failedExtractUrls: [
					...run.progress.failedExtractUrls,
					...result.failedUrls,
				],
				rejectedQuotes: run.progress.rejectedQuotes + result.rejected.length,
			};
			const remaining = pending.length - batch.length;
			await db
				.update(runs)
				.set({
					status: nextStatus(remaining === 0 ? "extracted" : "extracting"),
					usage: budget.snapshot(),
					progress: patchProgress(progress),
					updatedAt: new Date(),
				})
				.where(eq(runs.id, input.runId));
			await log.flush(db, input.runId);

			return {
				evidence: result.evidence,
				rejected: result.rejected,
				failedUrls: result.failedUrls,
				remaining,
				usage: budget.snapshot(),
			};
		}),

	/** Competitors, gaps and the case against the headline, from checked quotes the founder kept. */
	synthesize: publicProcedure
		.input(runIdInput)
		.handler(async ({ input, context }) => {
			const { db, engineEnv } = context;
			const run = await loadRun(db, input.runId);
			const rows = await db
				.select()
				.from(runEvidence)
				.where(eq(runEvidence.runId, input.runId));
			const evidence = rows.map(toVotedEvidence);
			const kept = evidence.filter((e) => e.founderVote !== "not_relevant");
			if (kept.length === 0) {
				throw new ORPCError("CONFLICT", {
					message: "No evidence to summarise yet",
				});
			}
			const budget = new Budget(DEFAULT_BUDGET, run.usage);
			const log = new DbRunLog();
			const synthesis = await synthesize({
				evidence: kept,
				input: run.input,
				verdict: computeHeadline(evidence).verdict,
				candidates: buildCandidates(modelConfigFromEnv(engineEnv)),
				budget,
				log,
			});
			await db
				.update(runs)
				.set({
					progress: patchProgress({ synthesis }),
					usage: budget.snapshot(),
					updatedAt: new Date(),
				})
				.where(eq(runs.id, input.runId));
			await log.flush(db, input.runId);
			return { synthesis, usage: budget.snapshot() };
		}),

	/** Checkpoint: the founder marks a piece of evidence relevant or not; the headline is recomputed. */
	vote: publicProcedure
		.input(
			runIdInput.extend({
				evidenceId: z.string(),
				vote: voteSchema,
			})
		)
		.handler(async ({ input, context }) => {
			const { db } = context;
			const updated = await db
				.update(runEvidence)
				.set({ founderVote: input.vote })
				.where(
					and(
						eq(runEvidence.runId, input.runId),
						eq(runEvidence.id, input.evidenceId)
					)
				)
				.returning({ id: runEvidence.id });
			if (updated.length === 0) {
				throw new ORPCError("NOT_FOUND", {
					message: "Evidence not found in this run",
				});
			}
			const rows = await db
				.select()
				.from(runEvidence)
				.where(eq(runEvidence.runId, input.runId));
			return { headline: computeHeadline(rows.map(toVotedEvidence)) };
		}),

	/** Final checkpoint: the founder records the decision and what would change their mind. */
	decide: publicProcedure
		.input(runIdInput.extend(decisionSchema.omit({ decidedAt: true }).shape))
		.handler(async ({ input, context }) => {
			const { db } = context;
			await loadRun(db, input.runId); // 404 for an unknown run
			const { runId, ...choice } = input;
			const decision = { ...choice, decidedAt: new Date().toISOString() };
			await db
				.update(runs)
				.set({
					status: "decided",
					progress: patchProgress({ decision }),
					updatedAt: new Date(),
				})
				.where(eq(runs.id, runId));
			return { decision };
		}),

	/** Current state of a run, for the progress screen and replay. */
	get: publicProcedure.input(runIdInput).handler(async ({ input, context }) => {
		const { db } = context;
		const run = await loadRun(db, input.runId);
		const pageRows = await db
			.select({
				url: runPages.url,
				status: runPages.status,
				title: runPages.title,
				source: runPages.source,
				failureReason: runPages.failureReason,
				queryIds: runPages.queryIds,
			})
			.from(runPages)
			.where(eq(runPages.runId, input.runId))
			.orderBy(asc(runPages.url));
		const evidence = await db
			.select()
			.from(runEvidence)
			.where(eq(runEvidence.runId, input.runId))
			.orderBy(asc(runEvidence.url));
		const votedEvidence = evidence.map(toVotedEvidence);
		const events = await db
			.select()
			.from(runEvents)
			.where(eq(runEvents.runId, input.runId))
			.orderBy(desc(runEvents.id))
			.limit(EVENTS_RETURNED);

		return {
			runId: run.row.id,
			status: run.row.status,
			input: run.input,
			plan: run.plan,
			progress: run.progress,
			usage: run.usage,
			limits: DEFAULT_BUDGET,
			pages: pageRows,
			evidence: votedEvidence,
			headline: computeHeadline(votedEvidence),
			events: events.reverse(),
			createdAt: run.row.createdAt,
		};
	}),
};
