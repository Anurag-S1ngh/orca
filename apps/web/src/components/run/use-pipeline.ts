"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import type { RunState } from "@/lib/run";
import { client, orpc } from "@/utils/orpc";

export type Stage =
	| "searching"
	| "reading"
	| "extracting"
	| "review"
	| "decided";

const STAGE_BY_STATUS: Record<string, Stage> = {
	planned: "searching",
	searching: "searching",
	searched: "reading",
	reading: "reading",
	read: "extracting",
	extracting: "extracting",
	extracted: "review",
	decided: "decided",
};
const POLL_MS = 2000;
const PAGES_PER_READ = 8;

export function stageOf(status: string): Stage {
	return STAGE_BY_STATUS[status] ?? "review";
}

const STEP_RETRIES = 2;

/** Writes the summary after new evidence; best effort, the panel offers a retry. */
async function summarise(runId: string): Promise<void> {
	try {
		await client.research.synthesize({ runId });
	} catch {
		// Busy free models: the summary panel shows a "Write summary" button instead.
	}
}
const RETRY_DELAY_MS = 2000;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Retries a step on transient failures (dropped DB connection, busy model); every step is safe to repeat. */
async function withRetry<T>(step: () => Promise<T>): Promise<T> {
	for (let attempt = 0; ; attempt += 1) {
		try {
			// biome-ignore lint/performance/noAwaitInLoops: a retry must wait for the previous attempt
			return await step();
		} catch (error) {
			if (attempt >= STEP_RETRIES) {
				throw error;
			}
			await wait(RETRY_DELAY_MS * (attempt + 1));
		}
	}
}

/** Runs one step until the server reports nothing left, then returns. */
async function drain(
	step: () => Promise<{ remaining: number }>,
	onProgress: () => void
): Promise<void> {
	let remaining = 1;
	while (remaining > 0) {
		// biome-ignore lint/performance/noAwaitInLoops: each call continues where the previous one stopped
		({ remaining } = await withRetry(step));
		onProgress();
	}
}

/**
 * Drives a run from the browser: search -> read pages -> extract evidence,
 * one short server call at a time. Resumes from the run's saved status, so a
 * reload continues where it left off.
 */
export function usePipeline(runId: string) {
	const queryClient = useQueryClient();
	const [error, setError] = useState<string>();
	const [running, setRunning] = useState(false);
	/** True while the summary is being written in the background (part of `running`). */
	const [summarising, setSummarising] = useState(false);
	const started = useRef(false);

	const options = orpc.research.get.queryOptions({ input: { runId } });
	const run = useQuery({
		...options,
		refetchInterval: running ? POLL_MS : false,
	});

	const refresh = useCallback(
		() => void queryClient.invalidateQueries({ queryKey: options.queryKey }),
		[queryClient, options.queryKey]
	);

	const writeSummary = useCallback(async () => {
		setSummarising(true);
		try {
			await summarise(runId);
		} finally {
			setSummarising(false);
		}
	}, [runId]);

	/** Runs work with the shared running/error state. */
	const track = useCallback(
		async (work: () => Promise<void>) => {
			setRunning(true);
			setError(undefined);
			try {
				await work();
			} catch (e) {
				setError(e instanceof Error ? e.message : String(e));
			} finally {
				setRunning(false);
				refresh();
			}
		},
		[refresh]
	);

	const drive = useCallback(
		(fromStatus: string) =>
			track(async () => {
				const stage = stageOf(fromStatus);
				if (stage === "searching") {
					await drain(() => client.research.search({ runId }), refresh);
				}
				if (stage === "searching" || stage === "reading") {
					await drain(
						() => client.research.read({ runId, max: PAGES_PER_READ }),
						refresh
					);
				}
				if (stage !== "review" && stage !== "decided") {
					await drain(() => client.research.extract({ runId }), refresh);
					refresh();
					await writeSummary();
				}
			}),
		[runId, refresh, track, writeSummary]
	);

	/** "Search harder against this idea": extra counter-searches, then read and extract their pages. */
	const searchHarder = useCallback(
		() =>
			track(async () => {
				await withRetry(() => client.research.counterSearch({ runId }));
				refresh();
				await drain(
					() => client.research.read({ runId, max: PAGES_PER_READ }),
					refresh
				);
				await drain(() => client.research.extract({ runId }), refresh);
				refresh();
				await writeSummary();
			}),
		[runId, refresh, track, writeSummary]
	);

	/** Re-queues pages whose extraction failed on busy free models, then extracts them. */
	const retryFailedPages = useCallback(
		() =>
			track(async () => {
				let retryFailed = true;
				await drain(() => {
					const call = client.research.extract({ runId, retryFailed });
					retryFailed = false;
					return call;
				}, refresh);
			}),
		[runId, refresh, track]
	);

	const status = run.data?.status;
	useEffect(() => {
		if (status && !started.current) {
			started.current = true;
			drive(status);
		}
	}, [status, drive]);

	const retry = useCallback(() => {
		if (status) {
			drive(status);
		}
	}, [status, drive]);

	const setRun = useCallback(
		(update: (current: RunState) => RunState) =>
			queryClient.setQueryData<RunState>(options.queryKey, (current) =>
				current ? update(current) : current
			),
		[queryClient, options.queryKey]
	);

	return {
		run,
		running,
		summarising,
		error,
		retry,
		retryFailedPages,
		searchHarder,
		setRun,
	};
}
