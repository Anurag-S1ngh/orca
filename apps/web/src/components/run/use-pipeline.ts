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

/** Runs one step until the server reports nothing left, then returns. */
async function drain(
	step: () => Promise<{ remaining: number }>,
	onProgress: () => void
): Promise<void> {
	let remaining = 1;
	while (remaining > 0) {
		// biome-ignore lint/performance/noAwaitInLoops: each call continues where the previous one stopped
		({ remaining } = await step());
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

	const drive = useCallback(
		async (fromStatus: string) => {
			setRunning(true);
			setError(undefined);
			try {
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
				}
			} catch (e) {
				setError(e instanceof Error ? e.message : String(e));
			} finally {
				setRunning(false);
				refresh();
			}
		},
		[runId, refresh]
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

	return { run, running, error, retry, setRun };
}
