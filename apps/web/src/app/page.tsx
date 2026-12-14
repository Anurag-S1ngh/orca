"use client";

import { Button } from "@orca/ui/components/button";
import { Input } from "@orca/ui/components/input";
import { Label } from "@orca/ui/components/label";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import type { FormEvent } from "react";
import { useState } from "react";
import { toast } from "sonner";
import type { Guess } from "@/lib/run";
import { GUESS_TEXT } from "@/lib/run";
import { client } from "@/utils/orpc";

const EXAMPLE = {
	idea: "Scheduling tool for physiotherapy clinics",
	region: "France",
	targetCustomer: "Small clinics (2-5 physios)",
};
const GUESSES = Object.entries(GUESS_TEXT) as [Guess, string][];

export default function StartPage() {
	const router = useRouter();
	const [idea, setIdea] = useState("");
	const [region, setRegion] = useState("France");
	const [targetCustomer, setTargetCustomer] = useState("");
	const [guess, setGuess] = useState<Guess | null>(null);

	const start = useMutation({
		mutationFn: (pays: Guess) =>
			client.research.start({
				idea,
				region,
				targetCustomer: targetCustomer.trim() || undefined,
				guess: { pays },
			}),
		onSuccess: ({ runId }) => router.push(`/run?id=${runId}`),
		onError: (error) =>
			toast.error(`Could not start the research: ${error.message}`),
	});

	const fillExample = () => {
		setIdea(EXAMPLE.idea);
		setRegion(EXAMPLE.region);
		setTargetCustomer(EXAMPLE.targetCustomer);
	};

	const onSubmit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (guess) {
			start.mutate(guess);
		}
	};

	return (
		<main className="mx-auto w-full max-w-2xl px-5 py-10">
			<h1 className="text-3xl font-semibold tracking-tight">
				Do your customers already pay for this?
			</h1>
			<p className="text-muted-foreground mt-3">
				Orca searches the web for evidence that your customers spend money on
				the problem today, and evidence that they don't. Every claim links to
				its source. You make the call.
			</p>

			<form className="mt-8 grid gap-5" onSubmit={onSubmit}>
				<div className="grid gap-2">
					<Label htmlFor="idea">Product idea</Label>
					<Input
						id="idea"
						maxLength={300}
						minLength={5}
						onChange={(e) => setIdea(e.target.value)}
						placeholder="e.g. Invoice chasing tool for design studios"
						required
						value={idea}
					/>
				</div>
				<div className="grid gap-5 sm:grid-cols-2">
					<div className="grid gap-2">
						<Label htmlFor="region">Country or region</Label>
						<Input
							id="region"
							maxLength={80}
							minLength={2}
							onChange={(e) => setRegion(e.target.value)}
							required
							value={region}
						/>
					</div>
					<div className="grid gap-2">
						<Label htmlFor="customer">
							Target customer{" "}
							<span className="text-muted-foreground">(optional)</span>
						</Label>
						<Input
							id="customer"
							maxLength={120}
							onChange={(e) => setTargetCustomer(e.target.value)}
							placeholder="e.g. Small clinics"
							value={targetCustomer}
						/>
					</div>
				</div>

				<fieldset className="grid gap-3 rounded-lg border p-4">
					<legend className="px-1 text-sm font-medium">
						Your guess first: do they already pay to solve this?
					</legend>
					<p className="text-muted-foreground text-sm">
						Commit before you see any evidence. Orca hides your guess until you
						have made your decision, then shows how it compares.
					</p>
					<div className="flex flex-wrap gap-2">
						{GUESSES.map(([value, label]) => (
							<label
								className="has-checked:border-primary has-checked:bg-muted flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm"
								key={value}
							>
								<input
									checked={guess === value}
									className="accent-primary"
									name="guess"
									onChange={() => setGuess(value)}
									required
									type="radio"
									value={value}
								/>
								{label}
							</label>
						))}
					</div>
				</fieldset>

				<div className="flex flex-wrap items-center gap-3">
					<Button disabled={start.isPending || !guess} type="submit">
						{start.isPending ? "Planning searches…" : "Start research"}
					</Button>
					<Button onClick={fillExample} type="button" variant="outline">
						Try an example
					</Button>
				</div>
				{start.isPending ? (
					<p className="text-muted-foreground text-sm" role="status">
						Planning the searches with a free AI model. This can take up to a
						minute when free models are busy.
					</p>
				) : null}
			</form>
		</main>
	);
}
