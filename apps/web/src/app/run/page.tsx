"use client";

import { Button } from "@orca/ui/components/button";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { DecisionPanel } from "@/components/run/decision-panel";
import { EvidenceList } from "@/components/run/evidence-list";
import { HeadlinePanel } from "@/components/run/headline-panel";
import { ProgressPanel } from "@/components/run/progress-panel";
import { RunNotes } from "@/components/run/run-notes";
import { SectionNav } from "@/components/run/section-nav";
import { SynthesisPanel } from "@/components/run/synthesis-panel";
import { stageOf, usePipeline } from "@/components/run/use-pipeline";

function RunView({ id }: { id: string }) {
	const {
		run,
		running,
		summarising,
		error,
		retry,
		retryFailedPages,
		searchHarder,
		setRun,
	} = usePipeline(id);

	if (run.isError) {
		return (
			<main
				className="text-destructive mx-auto w-full max-w-3xl px-5 py-16 text-center"
				role="alert"
			>
				Could not load this run: {run.error.message}
			</main>
		);
	}
	const state = run.data;
	if (!state) {
		return (
			<main
				className="text-muted-foreground mx-auto flex w-full max-w-3xl items-center justify-center gap-3 px-5 py-16"
				role="status"
			>
				<span
					aria-hidden="true"
					className="bg-toy-blue size-3 animate-bounce rounded-full"
				/>
				Loading the research run…
			</main>
		);
	}
	const stage = stageOf(state.status);
	const researching = stage !== "review" && stage !== "decided";
	const failedPages = state.progress.failedExtractUrls.length;
	const counterQueries = state.plan.queries.filter((q) => q.counter);
	const searchedHarder = counterQueries.length > 0;

	return (
		<main className="mx-auto grid w-full max-w-3xl gap-6 px-5 pt-8 pb-20 sm:pt-14">
			<header className="pop-in flex flex-col items-center text-center">
				<p className="bg-surface text-muted-foreground rounded-[20px] px-4 py-1.5 text-sm">
					{state.input.region}
					{state.input.targetCustomer
						? ` · ${state.input.targetCustomer}`
						: null}
				</p>
				<h1 className="mt-4 max-w-[640px] text-[32px] leading-[1.1] tracking-[-0.02em] text-balance sm:text-[44px]">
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
			{researching ? null : (
				<SectionNav
					sections={[
						{ id: "result", label: "Result" },
						{ id: "summary", label: "Summary" },
						{ id: "evidence", label: `Evidence ${state.evidence.length}` },
						{
							id: "decide",
							label: stage === "decided" ? "Your decision" : "Decide",
						},
					]}
				/>
			)}
			<RunNotes
				failedPages={researching ? 0 : failedPages}
				onRetryFailed={retryFailedPages}
				running={running}
				summarising={summarising}
				warnings={state.plan.warnings}
			/>
			{researching ? null : (
				<>
					<HeadlinePanel headline={state.headline} />
					{searchedHarder ? (
						<p className="text-muted-foreground text-center text-sm">
							Searched harder: {counterQueries.length} extra searches for
							evidence against the idea are included.
						</p>
					) : null}
					{stage === "review" && !searchedHarder ? (
						<div className="bg-surface-soft flex flex-col items-start gap-3 rounded-[20px] p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
							<span>
								Not convinced? Run 5 more searches aimed only at evidence that
								they don't pay.
							</span>
							<Button
								disabled={running}
								onClick={searchHarder}
								size="sm"
								variant="outline"
							>
								{running && !summarising
									? "Searching…"
									: "Search harder against this idea"}
							</Button>
						</div>
					) : null}
					<SynthesisPanel
						locked={stage === "decided"}
						run={state}
						setRun={setRun}
						writing={summarising}
					/>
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

function RunFromQuery() {
	const id = useSearchParams().get("id");
	if (!id) {
		return (
			<main
				className="mx-auto w-full max-w-3xl px-5 py-16 text-center"
				role="alert"
			>
				No research run given. Start a new one from the home page.
			</main>
		);
	}
	return <RunView id={id} />;
}

/** /run?id=... (a query string, so the app can be exported as static files). */
export default function RunPage() {
	return (
		<Suspense>
			<RunFromQuery />
		</Suspense>
	);
}
