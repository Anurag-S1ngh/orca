"use client";

import { Button } from "@orca/ui/components/button";
import { useMutation } from "@tanstack/react-query";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { REVEAL_EVIDENCE_EVENT } from "@/lib/evidence-nav";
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
/** Quotes shown at once; "Show more" adds another page. */
const PAGE_SIZE = 8;

function matches(e: EvidenceItem, filter: Filter): boolean {
	if (filter === "unreviewed") {
		return !e.founderVote;
	}
	return filter === "all" || e.stance === filter;
}

const pagesFor = (count: number): number =>
	Math.ceil(count / PAGE_SIZE) * PAGE_SIZE;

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
	const relevant = item.founderVote === "relevant";
	const toggle = (vote: NonNullable<Vote>) =>
		onVote(item.founderVote === vote ? null : vote);
	return (
		<li
			className={`bg-surface focus-visible:ring-ring scroll-mt-40 rounded-[20px] p-4 transition-opacity outline-none focus-visible:ring-2 sm:px-5 ${left ? "opacity-60" : ""}`}
			id={item.id}
			tabIndex={-1}
		>
			<div className="flex flex-wrap items-center gap-2 text-xs">
				<span className="bg-background rounded-full px-2.5 py-1 font-medium capitalize">
					{item.strength}
				</span>
				<span className="bg-background rounded-full px-2.5 py-1">
					{SPEND_BOX_LABELS[item.spendBox].title}
				</span>
				<span
					className={`flex items-center gap-1.5 font-medium ${item.stance === "for" ? "" : "text-destructive"}`}
				>
					<span
						aria-hidden="true"
						className={`size-2 rounded-full ${item.stance === "for" ? "bg-toy-green" : "bg-toy-red"}`}
					/>
					{item.stance === "for"
						? "Supports: they pay"
						: "Against: they don't pay"}
				</span>
			</div>
			<blockquote className="mt-2.5 text-[15px] leading-relaxed">
				“{item.quote}”
			</blockquote>
			<div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
				<p className="text-muted-foreground min-w-0 text-xs">
					{SOURCE_TYPE_TEXT[item.sourceType]} ·{" "}
					<a
						className="hover:text-foreground rounded-sm underline underline-offset-2"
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
				<div className="flex shrink-0 gap-2">
					<Button
						aria-pressed={relevant}
						className={relevant ? "" : "bg-background hover:bg-accent"}
						disabled={disabled}
						onClick={() => toggle("relevant")}
						size="sm"
						variant={relevant ? "default" : "outline"}
					>
						<ThumbsUp aria-hidden="true" data-icon="inline-start" />
						Relevant
					</Button>
					<Button
						aria-pressed={left}
						className={left ? "" : "bg-background hover:bg-accent"}
						disabled={disabled}
						onClick={() => toggle("not_relevant")}
						size="sm"
						variant={left ? "default" : "outline"}
					>
						<ThumbsDown aria-hidden="true" data-icon="inline-start" />
						Not relevant
					</Button>
				</div>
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
	const [shown, setShown] = useState(PAGE_SIZE);
	/** A quote another panel asked to open (or the page's #hash on load). */
	const [revealId, setRevealId] = useState<string | null>(null);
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

	const sorted = [...run.evidence].sort(
		(a, b) => STRENGTH_ORDER[a.strength] - STRENGTH_ORDER[b.strength]
	);
	const items = sorted.filter((e) => matches(e, filter));
	const visible = items.slice(0, shown);
	const remaining = items.length - visible.length;
	const reviewed = run.evidence.filter((e) => e.founderVote).length;
	const countFor = (value: Filter) =>
		run.evidence.filter((e) => matches(e, value)).length;

	const pickFilter = (value: Filter) => {
		setFilter(value);
		setShown(PAGE_SIZE);
	};

	useEffect(() => {
		const onReveal = (event: Event) =>
			setRevealId((event as CustomEvent<string>).detail);
		window.addEventListener(REVEAL_EVIDENCE_EVENT, onReveal);
		const hash = decodeURIComponent(window.location.hash.slice(1));
		if (hash) {
			setRevealId(hash);
		}
		return () => window.removeEventListener(REVEAL_EVIDENCE_EVENT, onReveal);
	}, []);

	// Make the requested quote visible (switch to "All", load enough pages), then scroll to it.
	// biome-ignore lint/correctness/useExhaustiveDependencies: filter and shown are listed so the effect runs again once the list has rendered the requested quote.
	useEffect(() => {
		if (!revealId) {
			return;
		}
		const element = document.querySelector<HTMLElement>(
			`#${CSS.escape(revealId)}`
		);
		if (element) {
			const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)")
				.matches;
			element.scrollIntoView({
				block: "center",
				behavior: smooth ? "smooth" : "auto",
			});
			element.focus({ preventScroll: true });
			window.history.replaceState(null, "", `#${revealId}`);
			setRevealId(null);
			return;
		}
		const index = [...run.evidence]
			.sort((a, b) => STRENGTH_ORDER[a.strength] - STRENGTH_ORDER[b.strength])
			.findIndex((e) => e.id === revealId);
		if (index < 0) {
			setRevealId(null);
			return;
		}
		setFilter("all");
		setShown((current) => Math.max(current, pagesFor(index + 1)));
	}, [revealId, run.evidence, filter, shown]);

	return (
		<section
			aria-labelledby="evidence-title"
			className="pop-in mt-4 scroll-mt-36"
			id="evidence"
		>
			<div className="flex flex-col items-center gap-4 text-center">
				<div>
					<h2
						className="text-[32px] leading-[1.1] tracking-[-0.02em] sm:text-[44px]"
						id="evidence-title"
					>
						Evidence ({run.evidence.length})
					</h2>
					<p className="text-muted-foreground mx-auto mt-2 max-w-[420px] text-[15px]">
						Reviewed {reviewed} of {run.evidence.length}. Mark what does not
						apply to your customer; the headline updates.
					</p>
				</div>
				<fieldset className="bg-surface flex max-w-full min-w-0 gap-0.5 overflow-x-auto rounded-full p-1 sm:gap-1 [&>button]:shrink-0">
					<legend className="sr-only">Filter evidence</legend>
					{FILTERS.map((f) => (
						<Button
							aria-pressed={filter === f.value}
							className={`px-2.5 text-[13px] sm:px-4 sm:text-sm ${filter === f.value ? "" : "hover:bg-background"}`}
							key={f.value}
							onClick={() => pickFilter(f.value)}
							size="sm"
							variant={filter === f.value ? "secondary" : "ghost"}
						>
							{f.label}
							<span className="opacity-70">{countFor(f.value)}</span>
						</Button>
					))}
				</fieldset>
			</div>
			{items.length === 0 ? (
				<p className="text-muted-foreground bg-surface-soft mt-6 rounded-[20px] p-6 text-center text-sm">
					No evidence in this view.
				</p>
			) : (
				<>
					<ul className="mt-6 grid gap-2.5">
						{visible.map((item) => (
							<EvidenceCard
								disabled={locked || vote.isPending}
								item={item}
								key={item.id}
								onVote={(v) => vote.mutate({ evidenceId: item.id, vote: v })}
							/>
						))}
					</ul>
					<div className="mt-5 flex flex-col items-center gap-3">
						<p aria-live="polite" className="text-muted-foreground text-sm">
							Showing {visible.length} of {items.length}
						</p>
						{remaining > 0 ? (
							<div className="flex flex-wrap justify-center gap-2">
								<Button
									onClick={() => setShown((current) => current + PAGE_SIZE)}
									variant="outline"
								>
									Show {Math.min(PAGE_SIZE, remaining)} more
								</Button>
								{remaining > PAGE_SIZE ? (
									<Button
										onClick={() => setShown(items.length)}
										variant="ghost"
									>
										Show all {items.length}
									</Button>
								) : null}
							</div>
						) : null}
					</div>
				</>
			)}
		</section>
	);
}
