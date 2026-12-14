import { Button } from "@orca/ui/components/button";
import type { RunState } from "@/lib/run";
import type { Stage } from "./use-pipeline";

const STEPS: { stage: Stage; label: string }[] = [
	{ stage: "searching", label: "Searching the web" },
	{ stage: "reading", label: "Reading pages" },
	{
		stage: "extracting",
		label: "Pulling out evidence and checking every quote",
	},
];
const ORDER: Stage[] = [
	"searching",
	"reading",
	"extracting",
	"review",
	"decided",
];
const RECENT_EVENTS = 6;

function stepState(step: Stage, current: Stage): "done" | "active" | "waiting" {
	const diff = ORDER.indexOf(current) - ORDER.indexOf(step);
	if (diff > 0) {
		return "done";
	}
	return diff === 0 ? "active" : "waiting";
}

const MARK = { done: "✓", active: "…", waiting: "·" } as const;

export function ProgressPanel({
	run,
	stage,
	running,
	error,
	onRetry,
}: {
	run: RunState;
	stage: Stage;
	running: boolean;
	error?: string;
	onRetry: () => void;
}) {
	const { usage, limits, progress, plan } = run;
	const pagesOk = run.pages.filter((p) => p.status === "ok").length;
	const pageLimit =
		limits.pages +
		(plan.queries.some((q) => q.counter) ? limits.counterPages : 0);
	const events = run.events.slice(-RECENT_EVENTS).reverse();

	return (
		<section aria-labelledby="progress-title" className="rounded-lg border p-5">
			<h2 className="font-medium" id="progress-title">
				Researching
			</h2>
			<ol className="mt-3 grid gap-1 text-sm">
				{STEPS.map(({ stage: step, label }) => {
					const state = stepState(step, stage);
					return (
						<li
							className={state === "waiting" ? "text-muted-foreground" : ""}
							key={step}
						>
							<span aria-hidden="true" className="inline-block w-5">
								{MARK[state]}
							</span>
							{label}
							<span className="sr-only"> ({state})</span>
						</li>
					);
				})}
			</ol>

			<dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
				<div>
					<dt className="text-muted-foreground">Searches</dt>
					<dd className="font-mono">
						{progress.searchedQueryIds.length}/{plan.queries.length}
					</dd>
				</div>
				<div>
					<dt className="text-muted-foreground">Pages read</dt>
					<dd className="font-mono">
						{pagesOk}/{pageLimit}
					</dd>
				</div>
				<div>
					<dt className="text-muted-foreground">Quotes kept</dt>
					<dd className="font-mono">{run.evidence.length}</dd>
				</div>
				<div>
					<dt className="text-muted-foreground">Quotes rejected</dt>
					<dd className="font-mono">{progress.rejectedQuotes}</dd>
				</div>
			</dl>
			<p className="text-muted-foreground mt-3 font-mono text-xs">
				{usage.aiCalls}/{limits.aiCalls} AI calls ·{" "}
				{(usage.inputTokens + usage.outputTokens).toLocaleString()} tokens ·{" "}
				{usage.providerCalls} search calls · €0.00
			</p>

			{running ? (
				<p className="text-muted-foreground mt-3 text-sm" role="status">
					Free models can be slow: each evidence step may take about a minute.
				</p>
			) : null}
			{error ? (
				<div
					className="bg-destructive/10 mt-3 flex flex-wrap items-center gap-3 rounded-md p-3 text-sm"
					role="alert"
				>
					<span>Something failed: {error}</span>
					<Button onClick={onRetry} size="sm" variant="outline">
						Continue
					</Button>
				</div>
			) : null}

			{events.length > 0 && (
				<details className="mt-4 text-sm">
					<summary className="text-muted-foreground cursor-pointer">
						What the agent just did
					</summary>
					<ul className="mt-2 grid gap-1 font-mono text-xs">
						{events.map((e) => (
							<li
								className={e.level === "info" ? "" : "text-destructive"}
								key={e.id}
							>
								{e.message}
							</li>
						))}
					</ul>
				</details>
			)}
		</section>
	);
}
