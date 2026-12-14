"use client";

import { Button } from "@orca/ui/components/button";
import { useMutation } from "@tanstack/react-query";
import type { KeyboardEvent, ReactNode } from "react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { revealEvidence } from "@/lib/evidence-nav";
import type { RunState } from "@/lib/run";
import { domainOf } from "@/lib/run";
import { client } from "@/utils/orpc";

function Sources({ ids, run }: { ids: string[]; run: RunState }) {
	const byId = new Map(run.evidence.map((e) => [e.id, e]));
	return (
		<span className="text-muted-foreground text-xs">
			{" "}
			(
			{ids.map((id, i) => (
				<span key={id}>
					{i > 0 ? ", " : null}
					<a
						className="hover:text-foreground rounded-sm underline underline-offset-2"
						href={`#${id}`}
						onClick={(event) => {
							event.preventDefault();
							revealEvidence(id);
						}}
					>
						{domainOf(byId.get(id)?.url ?? "")}
					</a>
				</span>
			))}
			)
		</span>
	);
}

type Synthesis = NonNullable<RunState["progress"]["synthesis"]>;
type TabId = "competitors" | "gaps" | "against";

const Bullets = ({
	items,
	run,
	empty,
}: {
	items: { text: string; evidenceIds: string[] }[];
	run: RunState;
	empty: string;
}) =>
	items.length === 0 ? (
		<p className="text-muted-foreground">{empty}</p>
	) : (
		<ul className="grid list-disc gap-2 pl-5">
			{items.map((item) => (
				<li key={item.text}>
					{item.text}
					<Sources ids={item.evidenceIds} run={run} />
				</li>
			))}
		</ul>
	);

/** Competitors, gaps and the case against, one at a time instead of three stacked lists. */
function SummaryTabs({
	run,
	synthesis,
}: {
	run: RunState;
	synthesis: Synthesis;
}) {
	const [active, setActive] = useState<TabId>("competitors");
	const tabRefs = useRef<Partial<Record<TabId, HTMLButtonElement | null>>>({});

	const tabs: {
		id: TabId;
		label: string;
		count: number;
		dot: string;
		panel: ReactNode;
	}[] = [
		{
			id: "competitors",
			label: "Who sells to them",
			count: synthesis.competitors.length,
			dot: "bg-toy-blue",
			panel:
				synthesis.competitors.length === 0 ? (
					<p className="text-muted-foreground">
						No competitor named in the evidence.
					</p>
				) : (
					<ul className="grid gap-2">
						{synthesis.competitors.map((c) => (
							<li key={c.name}>
								<strong>{c.name}</strong>
								{c.pricing ? ` · ${c.pricing}` : null}
								{c.complaint ? ` · ${c.complaint}` : null}
								<Sources ids={c.evidenceIds} run={run} />
							</li>
						))}
					</ul>
				),
		},
		{
			id: "gaps",
			label: "Gaps",
			count: synthesis.gaps.length,
			dot: "bg-toy-green",
			panel: (
				<Bullets empty="No gaps found." items={synthesis.gaps} run={run} />
			),
		},
		{
			id: "against",
			label: "Case against",
			count: synthesis.devilsAdvocate.length,
			dot: "bg-toy-red",
			panel: (
				<>
					<p className="text-muted-foreground mb-3 text-sm">
						Devil's advocate: the strongest case against the headline.
					</p>
					<Bullets
						empty="No case against was written."
						items={synthesis.devilsAdvocate}
						run={run}
					/>
				</>
			),
		},
	];

	// Arrow keys move between tabs (WAI-ARIA tabs pattern).
	const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
		const index = tabs.findIndex((tab) => tab.id === active);
		const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
		if (step === undefined) {
			return;
		}
		event.preventDefault();
		const next = tabs[(index + step + tabs.length) % tabs.length];
		if (next) {
			setActive(next.id);
			tabRefs.current[next.id]?.focus();
		}
	};

	const current = tabs.find((tab) => tab.id === active) ?? tabs[0];

	return (
		<div className="mt-5">
			<div
				aria-label="Summary sections"
				className="bg-background flex gap-1 overflow-x-auto rounded-[22px] p-1"
				onKeyDown={onKeyDown}
				role="tablist"
			>
				{tabs.map((tab) => {
					const selected = tab.id === active;
					return (
						<button
							aria-controls={`summary-panel-${tab.id}`}
							aria-selected={selected}
							className={`press-squash focus-visible:outline-ring flex min-h-9 shrink-0 cursor-pointer items-center gap-2 rounded-full px-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 ${selected ? "bg-foreground text-background" : "text-muted-foreground hover:bg-surface hover:text-foreground"}`}
							id={`summary-tab-${tab.id}`}
							key={tab.id}
							onClick={() => setActive(tab.id)}
							ref={(element) => {
								tabRefs.current[tab.id] = element;
							}}
							role="tab"
							tabIndex={selected ? 0 : -1}
							type="button"
						>
							<span
								aria-hidden="true"
								className={`size-2 rounded-full ${tab.dot}`}
							/>
							{tab.label}
							<span className="opacity-70">{tab.count}</span>
						</button>
					);
				})}
			</div>
			{current ? (
				<div
					aria-labelledby={`summary-tab-${current.id}`}
					className="bg-background mt-3 rounded-[20px] p-4 text-[15px] sm:p-5"
					id={`summary-panel-${current.id}`}
					role="tabpanel"
				>
					{current.panel}
				</div>
			) : null}
		</div>
	);
}

export function SynthesisPanel({
	run,
	setRun,
	locked,
	writing = false,
}: {
	run: RunState;
	setRun: (update: (current: RunState) => RunState) => void;
	locked: boolean;
	/** The pipeline is writing the summary in the background right now. */
	writing?: boolean;
}) {
	const { synthesis } = run.progress;
	let buttonLabel = synthesis ? "Rewrite with my votes" : "Write summary";
	const write = useMutation({
		mutationFn: () => client.research.synthesize({ runId: run.runId }),
		onSuccess: ({ synthesis: next }) =>
			setRun((current) => ({
				...current,
				progress: { ...current.progress, synthesis: next },
			})),
		onError: (error) => toast.error(`Summary not written: ${error.message}`),
	});

	const busy = write.isPending || writing;
	if (busy) {
		buttonLabel = "Writing…";
	}

	return (
		<section
			aria-labelledby="synthesis-title"
			className="pop-in bg-surface scroll-mt-36 rounded-[24px] p-5 sm:p-8"
			id="summary"
		>
			<div className="flex flex-wrap items-center justify-between gap-3">
				<h2 className="text-2xl tracking-[-0.02em]" id="synthesis-title">
					Summary from the evidence
				</h2>
				{locked ? null : (
					<Button
						className="bg-background hover:bg-accent"
						disabled={busy}
						onClick={() => write.mutate()}
						size="sm"
						variant="outline"
					>
						{buttonLabel}
					</Button>
				)}
			</div>
			<p className="text-muted-foreground mt-2 text-sm">
				Written by the AI from checked quotes only. Every sentence links to its
				sources; sentences without a valid source are removed
				{synthesis?.droppedUncited
					? ` (${synthesis.droppedUncited} removed)`
					: ""}
				.
			</p>

			{synthesis ? (
				<SummaryTabs run={run} synthesis={synthesis} />
			) : (
				<p className="text-muted-foreground bg-surface-soft mt-4 rounded-[20px] p-4 text-sm">
					{busy
						? "Writing the summary…"
						: "No summary yet. Free models can be busy; try writing it."}
				</p>
			)}
		</section>
	);
}
