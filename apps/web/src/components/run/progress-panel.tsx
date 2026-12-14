import { Button } from "@orca/ui/components/button";
import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { RollingNumber } from "@/components/motion";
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

const STEP_ROW = {
	done: "",
	active: "bg-background soft-shadow",
	waiting: "text-muted-foreground",
} as const;

const StepMark = ({ state }: { state: keyof typeof STEP_ROW }) => {
	if (state === "done") {
		return (
			<span className="bg-toy-green grid size-6 shrink-0 place-items-center rounded-full text-white">
				<Check className="size-3.5" strokeWidth={3} />
			</span>
		);
	}
	if (state === "active") {
		return (
			<span className="relative grid size-6 shrink-0 place-items-center">
				<span className="bg-toy-blue/40 absolute inset-0 animate-ping rounded-full" />
				<span className="bg-toy-blue size-3 rounded-full" />
			</span>
		);
	}
	return (
		<span className="grid size-6 shrink-0 place-items-center">
			<span className="bg-input size-2.5 rounded-full" />
		</span>
	);
};

const Stat = ({ label, children }: { label: string; children: ReactNode }) => (
	<div className="bg-background soft-shadow rounded-[20px] p-4">
		<dt className="text-muted-foreground text-xs">{label}</dt>
		<dd className="font-heading mt-1 text-2xl">{children}</dd>
	</div>
);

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
		<section
			aria-labelledby="progress-title"
			className="pop-in bg-surface rounded-[24px] p-5 sm:p-8"
		>
			<h2 className="text-2xl tracking-[-0.02em]" id="progress-title">
				Researching
			</h2>
			<ol className="mt-4 grid gap-1.5 text-sm">
				{STEPS.map(({ stage: step, label }) => {
					const state = stepState(step, stage);
					return (
						<li
							className={`flex items-center gap-3 rounded-full px-2 py-1.5 transition-colors ${STEP_ROW[state]}`}
							key={step}
						>
							<span aria-hidden="true">
								<StepMark state={state} />
							</span>
							{label}
							<span className="sr-only"> ({state})</span>
						</li>
					);
				})}
			</ol>

			<dl className="mt-5 grid grid-cols-2 gap-3 text-sm lg:grid-cols-4">
				<Stat label="Searches">
					<RollingNumber
						value={`${progress.searchedQueryIds.length}/${plan.queries.length}`}
					/>
				</Stat>
				<Stat label="Pages read">
					<RollingNumber value={`${pagesOk}/${pageLimit}`} />
				</Stat>
				<Stat label="Quotes kept">
					<RollingNumber value={run.evidence.length} />
				</Stat>
				<Stat label="Quotes rejected">
					<RollingNumber value={progress.rejectedQuotes} />
				</Stat>
			</dl>
			<p className="text-muted-foreground mt-4 font-mono text-xs">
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
					className="bg-toy-red/10 mt-4 flex flex-wrap items-center gap-3 rounded-[20px] px-4 py-3 text-sm"
					role="alert"
				>
					<span>Something failed: {error}</span>
					<Button
						className="bg-background hover:bg-accent"
						onClick={onRetry}
						size="sm"
						variant="outline"
					>
						Continue
					</Button>
				</div>
			) : null}

			{events.length > 0 && (
				<details className="mt-4 text-sm">
					<summary className="text-muted-foreground hover:text-foreground w-fit cursor-pointer rounded-full">
						What the agent just did
					</summary>
					<ul className="bg-background mt-2 grid gap-1 rounded-[20px] p-4 font-mono text-xs">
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
