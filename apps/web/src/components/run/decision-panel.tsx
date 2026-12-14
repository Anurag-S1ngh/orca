"use client";

import { Button } from "@orca/ui/components/button";
import { Label } from "@orca/ui/components/label";
import { Textarea } from "@orca/ui/components/textarea";
import { useMutation } from "@tanstack/react-query";
import type { FormEvent } from "react";
import { useState } from "react";
import { toast } from "sonner";
import { buildReport, DECISION_TEXT, downloadText } from "@/lib/report";
import type { RunState } from "@/lib/run";
import { compareGuess, GUESS_TEXT, VERDICT_TEXT } from "@/lib/run";
import { client } from "@/utils/orpc";

type Choice = keyof typeof DECISION_TEXT;
const CHOICES = Object.entries(DECISION_TEXT) as [Choice, string][];
const MIN_TEXT = 10;

const COMPARISON_TEXT = {
	match: "Your guess matched the evidence.",
	near: "Your guess was partly right.",
	miss: "Your guess was the opposite of the evidence. Worth asking why.",
	unknown: "There was not enough evidence to check your guess.",
} as const;

function Reveal({ run }: { run: RunState }) {
	const { guess, decision } = run.progress;
	const comparison = guess
		? compareGuess(guess.pays, run.headline.verdict)
		: "unknown";
	const slug = run.input.idea
		.toLowerCase()
		.replace(/[^a-z0-9]+/gu, "-")
		.slice(0, 40);
	return (
		<section aria-labelledby="reveal-title" className="rounded-lg border p-5">
			<h2 className="font-medium" id="reveal-title">
				Your guess vs the evidence
			</h2>
			<dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
				<div>
					<dt className="text-muted-foreground">You guessed</dt>
					<dd>{guess ? GUESS_TEXT[guess.pays] : "Not recorded"}</dd>
				</div>
				<div>
					<dt className="text-muted-foreground">Evidence says</dt>
					<dd>{VERDICT_TEXT[run.headline.verdict]}</dd>
				</div>
			</dl>
			<p className="mt-3 text-sm font-medium">{COMPARISON_TEXT[comparison]}</p>
			{decision ? (
				<p className="mt-3 text-sm">
					You decided: <strong>{DECISION_TEXT[decision.choice]}</strong>
				</p>
			) : null}
			<Button
				className="mt-4"
				onClick={() => downloadText(`orca-${slug}.md`, buildReport(run))}
				variant="outline"
			>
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

	const decide = useMutation({
		mutationFn: (picked: Choice) =>
			client.research.decide({
				runId: run.runId,
				choice: picked,
				reason,
				changeMyMind,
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
		<section aria-labelledby="decide-title" className="rounded-lg border p-5">
			<h2 className="font-medium" id="decide-title">
				Your decision
			</h2>
			<p className="text-muted-foreground mt-1 text-sm">
				Orca does not decide for you. Your guess is revealed after you commit.
			</p>
			<form className="mt-4 grid gap-4" onSubmit={onSubmit}>
				<fieldset className="grid gap-2">
					<legend className="sr-only">Decision</legend>
					{CHOICES.map(([value, label]) => (
						<label
							className="flex cursor-pointer items-start gap-2 text-sm"
							key={value}
						>
							<input
								checked={choice === value}
								className="accent-primary mt-1"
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
					className="justify-self-start"
					disabled={decide.isPending || !choice}
					type="submit"
				>
					{decide.isPending ? "Saving…" : "Record my decision"}
				</Button>
			</form>
		</section>
	);
}
