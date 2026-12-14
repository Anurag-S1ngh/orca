"use client";

import { Button } from "@orca/ui/components/button";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { DecisionPanel } from "@/components/run/decision-panel";
import { EvidenceList } from "@/components/run/evidence-list";
import { HeadlinePanel } from "@/components/run/headline-panel";
import { ProgressPanel } from "@/components/run/progress-panel";
import { SynthesisPanel } from "@/components/run/synthesis-panel";
import { stageOf, usePipeline } from "@/components/run/use-pipeline";

function RunView({ id }: { id: string }) {
	const { run, running, error, retry, retryFailedPages, searchHarder, setRun } =
		usePipeline(id);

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
	const failedPages = state.progress.failedExtractUrls.length;
	const counterQueries = state.plan.queries.filter((q) => q.counter);
	const searchedHarder = counterQueries.length > 0;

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
			{!researching && failedPages > 0 ? (
				<div
					className="flex flex-wrap items-center gap-3 rounded-md border border-dashed p-3 text-sm"
					role="note"
				>
					<span>
						{failedPages} pages could not be analysed because the free AI models
						were busy. The headline uses the rest.
					</span>
					<Button
						disabled={running}
						onClick={retryFailedPages}
						size="sm"
						variant="outline"
					>
						{running ? "Analysing…" : "Try these pages again"}
					</Button>
				</div>
			) : null}
			{researching ? null : (
				<>
					<HeadlinePanel headline={state.headline} />
					{searchedHarder ? (
						<p className="text-muted-foreground text-sm">
							Searched harder: {counterQueries.length} extra searches for
							evidence against the idea are included.
						</p>
					) : null}
					{stage === "review" && !searchedHarder ? (
						<div className="flex flex-wrap items-center gap-3 rounded-md border p-3 text-sm">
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
								{running ? "Searching…" : "Search harder against this idea"}
							</Button>
						</div>
					) : null}
					<SynthesisPanel
						locked={stage === "decided"}
						run={state}
						setRun={setRun}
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
			<main className="mx-auto w-full max-w-3xl px-5 py-10" role="alert">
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
