"use client";

import { Button } from "@orca/ui/components/button";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import type { EvidenceItem, RunState } from "@/lib/run";
import { domainOf, SOURCE_TYPE_TEXT, SPEND_BOX_LABELS } from "@/lib/run";
import { client } from "@/utils/orpc";

type Vote = EvidenceItem["founderVote"];
type Filter = "all" | "for" | "against" | "unreviewed";

const FILTERS: { value: Filter; label: string }[] = [
	{ value: "all", label: "All" },
	{ value: "for", label: "For" },
	{ value: "against", label: "Against" },
	{ value: "unreviewed", label: "Not reviewed" },
];
const STRENGTH_ORDER = { strong: 0, medium: 1, weak: 2 } as const;

function matches(e: EvidenceItem, filter: Filter): boolean {
	if (filter === "unreviewed") {
		return !e.founderVote;
	}
	return filter === "all" || e.stance === filter;
}

function EvidenceCard({
	item,
	onVote,
	disabled,
}: {
	item: EvidenceItem;
	onVote: (vote: Vote) => void;
	disabled: boolean;
}) {
	const left = item.founderVote === "not_relevant";
	const toggle = (vote: NonNullable<Vote>) =>
		onVote(item.founderVote === vote ? null : vote);
	return (
		<li
			className={`scroll-mt-4 rounded-lg border p-4 ${left ? "opacity-60" : ""}`}
			id={item.id}
		>
			<div className="flex flex-wrap items-center gap-2 text-xs">
				<span className="bg-muted rounded px-2 py-0.5 font-medium capitalize">
					{item.strength}
				</span>
				<span className="bg-muted rounded px-2 py-0.5">
					{SPEND_BOX_LABELS[item.spendBox].title}
				</span>
				<span className={item.stance === "for" ? "" : "text-destructive"}>
					{item.stance === "for"
						? "Supports: they pay"
						: "Against: they don't pay"}
				</span>
			</div>
			<blockquote className="mt-3 border-l-2 pl-3 text-sm">
				“{item.quote}”
			</blockquote>
			<p className="text-muted-foreground mt-2 text-xs">
				{SOURCE_TYPE_TEXT[item.sourceType]} ·{" "}
				<a
					className="underline underline-offset-2"
					href={item.url}
					rel="noopener noreferrer"
					target="_blank"
				>
					{domainOf(item.url)}
				</a>{" "}
				· Quote checked on the page
				{item.price
					? ` · ${item.price.amount} ${item.price.currency} / ${item.price.period}`
					: null}
			</p>
			<div className="mt-3 flex gap-2">
				<Button
					aria-pressed={item.founderVote === "relevant"}
					disabled={disabled}
					onClick={() => toggle("relevant")}
					size="sm"
					variant={item.founderVote === "relevant" ? "default" : "outline"}
				>
					Relevant
				</Button>
				<Button
					aria-pressed={left}
					disabled={disabled}
					onClick={() => toggle("not_relevant")}
					size="sm"
					variant={left ? "default" : "outline"}
				>
					Not relevant
				</Button>
			</div>
		</li>
	);
}

export function EvidenceList({
	run,
	setRun,
	locked,
}: {
	run: RunState;
	setRun: (update: (current: RunState) => RunState) => void;
	locked: boolean;
}) {
	const [filter, setFilter] = useState<Filter>("all");
	const vote = useMutation({
		mutationFn: (input: { evidenceId: string; vote: Vote }) =>
			client.research.vote({ runId: run.runId, ...input }),
		onSuccess: ({ headline }, input) =>
			setRun((current) => ({
				...current,
				headline,
				evidence: current.evidence.map((e) =>
					e.id === input.evidenceId ? { ...e, founderVote: input.vote } : e
				),
			})),
		onError: (error) => toast.error(`Vote not saved: ${error.message}`),
	});

	const items = run.evidence
		.filter((e) => matches(e, filter))
		.sort((a, b) => STRENGTH_ORDER[a.strength] - STRENGTH_ORDER[b.strength]);
	const reviewed = run.evidence.filter((e) => e.founderVote).length;

	return (
		<section aria-labelledby="evidence-title">
			<div className="flex flex-wrap items-end justify-between gap-3">
				<div>
					<h2 className="font-medium" id="evidence-title">
						Evidence ({run.evidence.length})
					</h2>
					<p className="text-muted-foreground text-sm">
						Reviewed {reviewed} of {run.evidence.length}. Mark what does not
						apply to your customer; the headline updates.
					</p>
				</div>
				<fieldset className="flex flex-wrap gap-1">
					<legend className="sr-only">Filter evidence</legend>
					{FILTERS.map((f) => (
						<Button
							aria-pressed={filter === f.value}
							key={f.value}
							onClick={() => setFilter(f.value)}
							size="sm"
							variant={filter === f.value ? "secondary" : "ghost"}
						>
							{f.label}
						</Button>
					))}
				</fieldset>
			</div>
			{items.length === 0 ? (
				<p className="text-muted-foreground mt-4 text-sm">
					No evidence in this view.
				</p>
			) : (
				<ul className="mt-4 grid gap-3">
					{items.map((item) => (
						<EvidenceCard
							disabled={locked || vote.isPending}
							item={item}
							key={item.id}
							onVote={(v) => vote.mutate({ evidenceId: item.id, vote: v })}
						/>
					))}
				</ul>
			)}
		</section>
	);
}
