"use client";

import { use } from "react";
import { DecisionPanel } from "@/components/run/decision-panel";
import { EvidenceList } from "@/components/run/evidence-list";
import { HeadlinePanel } from "@/components/run/headline-panel";
import { ProgressPanel } from "@/components/run/progress-panel";
import { stageOf, usePipeline } from "@/components/run/use-pipeline";

export default function RunPage({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = use(params);
	const { run, running, error, retry, setRun } = usePipeline(id);

	if (run.isError) {
		return (
			<main className="mx-auto w-full max-w-3xl px-5 py-10" role="alert">
				Could not load this run: {run.error.message}
			</main>
		);
	}
	const state = run.data;
	if (!state) {
		return (
			<main className="mx-auto w-full max-w-3xl px-5 py-10" role="status">
				Loading the research run…
			</main>
		);
	}
	const stage = stageOf(state.status);
	const researching = stage !== "review" && stage !== "decided";

	return (
		<main className="mx-auto grid w-full max-w-3xl gap-6 px-5 py-10">
			<header>
				<p className="text-muted-foreground text-sm">
					{state.input.region}
					{state.input.targetCustomer
						? ` · ${state.input.targetCustomer}`
						: null}
				</p>
				<h1 className="text-2xl font-semibold tracking-tight">
					{state.input.idea}
				</h1>
			</header>

			{researching || error ? (
				<ProgressPanel
					error={error}
					onRetry={retry}
					run={state}
					running={running}
					stage={stage}
				/>
			) : null}
			{state.plan.warnings.map((w) => (
				<p
					className="rounded-md border border-dashed p-3 text-sm"
					key={w}
					role="note"
				>
					{w}
				</p>
			))}
			{researching ? null : (
				<>
					<HeadlinePanel headline={state.headline} />
					<EvidenceList
						locked={stage === "decided"}
						run={state}
						setRun={setRun}
					/>
					<DecisionPanel run={state} setRun={setRun} />
				</>
			)}
		</main>
	);
}
