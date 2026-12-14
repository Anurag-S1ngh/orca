"use client";

import { Button } from "@orca/ui/components/button";
import { Input } from "@orca/ui/components/input";
import { Label } from "@orca/ui/components/label";
import { Textarea } from "@orca/ui/components/textarea";
import { useMutation } from "@tanstack/react-query";
import { ArrowRight, Download } from "lucide-react";
import type { FormEvent } from "react";
import { useState } from "react";
import { toast } from "sonner";
import { buildReport, DECISION_TEXT, downloadText } from "@/lib/report";
import type { RunState } from "@/lib/run";
import { segmentsOf, VERDICT_TEXT } from "@/lib/run";
import { client } from "@/utils/orpc";
import type { MathsDraft } from "./market-maths";
import { MarketMathsFields, parseMaths, suggestedDraft } from "./market-maths";

type Choice = keyof typeof DECISION_TEXT;
const CHOICES = Object.entries(DECISION_TEXT) as [Choice, string][];
const MIN_TEXT = 10;

function Reveal({ run }: { run: RunState }) {
	const { decision } = run.progress;
	const slug = run.input.idea
		.toLowerCase()
		.replace(/[^a-z0-9]+/gu, "-")
		.slice(0, 40);
	return (
		<section
			aria-labelledby="reveal-title"
			className="pop-in bg-surface scroll-mt-36 rounded-[24px] p-5 text-center sm:p-8 lg:-mx-24 lg:p-10 xl:-mx-32"
			id="decide"
		>
			<h2
				className="text-[32px] leading-[1.1] tracking-[-0.02em] sm:text-[44px]"
				id="reveal-title"
			>
				Your decision
			</h2>
			<dl className="mt-6 grid gap-3 text-left sm:grid-cols-2">
				<div className="bg-background soft-shadow rounded-[20px] p-4">
					<dt className="text-muted-foreground text-sm">Evidence says</dt>
					<dd className="font-heading mt-1 text-xl">
						{VERDICT_TEXT[run.headline.verdict]}
					</dd>
				</div>
				<div className="bg-background soft-shadow rounded-[20px] p-4">
					<dt className="text-muted-foreground text-sm">You decided</dt>
					<dd className="font-heading mt-1 text-xl">
						{decision ? DECISION_TEXT[decision.choice] : "Not recorded"}
					</dd>
					{decision?.target ? (
						<dd className="text-muted-foreground mt-1 text-sm">
							Focus: {decision.target}
						</dd>
					) : null}
				</div>
			</dl>
			<Button
				className="mt-6"
				onClick={() => downloadText(`orca-${slug}.md`, buildReport(run))}
			>
				<Download aria-hidden="true" data-icon="inline-start" />
				Download report (Markdown)
			</Button>
		</section>
	);
}

export function DecisionPanel({
	run,
	setRun,
}: {
	run: RunState;
	setRun: (update: (current: RunState) => RunState) => void;
}) {
	const [choice, setChoice] = useState<Choice | null>(null);
	const [reason, setReason] = useState("");
	const [changeMyMind, setChangeMyMind] = useState("");
	const segments = segmentsOf(run.evidence);
	const [target, setTarget] = useState(
		run.input.targetCustomer ?? segments[0]?.name ?? ""
	);
	const [maths, setMaths] = useState<MathsDraft>(() => suggestedDraft(run));

	const decide = useMutation({
		mutationFn: (picked: Choice) =>
			client.research.decide({
				runId: run.runId,
				choice: picked,
				reason,
				changeMyMind,
				target: target.trim() || undefined,
				marketMaths: parseMaths(maths),
			}),
		onSuccess: ({ decision }) =>
			setRun((current) => ({
				...current,
				status: "decided",
				progress: { ...current.progress, decision },
			})),
		onError: (error) => toast.error(`Decision not saved: ${error.message}`),
	});

	if (run.progress.decision) {
		return <Reveal run={run} />;
	}

	const onSubmit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (choice) {
			decide.mutate(choice);
		}
	};

	return (
		<section
			aria-labelledby="decide-title"
			className="pop-in bg-surface scroll-mt-36 rounded-[24px] p-5 sm:p-8 lg:-mx-24 lg:p-10 xl:-mx-32"
			id="decide"
		>
			<h2
				className="text-center text-[32px] leading-[1.1] tracking-[-0.02em] sm:text-[44px]"
				id="decide-title"
			>
				Your decision
			</h2>
			<p className="text-muted-foreground mt-2 text-center text-[15px]">
				Orca does not decide for you.
			</p>
			<form className="mt-6 grid gap-5" onSubmit={onSubmit}>
				<div className="grid gap-2">
					<Label htmlFor="target">
						Which customer group will you focus on?
					</Label>
					{segments.length > 0 ? (
						<div className="flex flex-wrap gap-2">
							{segments.map((g) => (
								<Button
									aria-pressed={target === g.name}
									className={
										target === g.name ? "" : "bg-background hover:bg-accent"
									}
									key={g.name}
									onClick={() => setTarget(g.name)}
									size="sm"
									type="button"
									variant={target === g.name ? "secondary" : "outline"}
								>
									{g.name} ({g.for} for · {g.against} against)
								</Button>
							))}
						</div>
					) : null}
					<Input
						id="target"
						maxLength={200}
						onChange={(e) => setTarget(e.target.value)}
						value={target}
					/>
				</div>
				<MarketMathsFields draft={maths} onChange={setMaths} run={run} />
				<fieldset className="grid gap-2">
					<legend className="sr-only">Decision</legend>
					{CHOICES.map(([value, label]) => (
						<label
							className="press-squash bg-background has-checked:ring-foreground has-focus-visible:outline-ring flex min-h-12 cursor-pointer items-start gap-3 rounded-2xl px-4 py-3 text-[15px] has-checked:ring-2 has-focus-visible:outline-2 has-focus-visible:outline-offset-2"
							key={value}
						>
							<input
								checked={choice === value}
								className="accent-primary mt-1 size-4 shrink-0"
								name="choice"
								onChange={() => setChoice(value)}
								required
								type="radio"
							/>
							{label}
						</label>
					))}
				</fieldset>
				<div className="grid gap-2">
					<Label htmlFor="reason">
						Why? Point to the evidence that convinced you.
					</Label>
					<Textarea
						id="reason"
						minLength={MIN_TEXT}
						onChange={(e) => setReason(e.target.value)}
						required
						value={reason}
					/>
				</div>
				<div className="grid gap-2">
					<Label htmlFor="change-my-mind">What would change your mind?</Label>
					<Textarea
						id="change-my-mind"
						minLength={MIN_TEXT}
						onChange={(e) => setChangeMyMind(e.target.value)}
						placeholder="e.g. If 5 solo physios tell me they're happy with their current tool"
						required
						value={changeMyMind}
					/>
				</div>
				<Button
					className="w-full sm:w-auto sm:justify-self-start"
					disabled={decide.isPending || !choice}
					type="submit"
				>
					{decide.isPending ? "Saving…" : "Record my decision"}
					<ArrowRight aria-hidden="true" data-icon="inline-end" />
				</Button>
			</form>
		</section>
	);
}
