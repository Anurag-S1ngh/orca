"use client";

import { Button } from "@orca/ui/components/button";
import { Input } from "@orca/ui/components/input";
import { Label } from "@orca/ui/components/label";
import { useMutation } from "@tanstack/react-query";
import { ArrowRight, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import type { CSSProperties, FormEvent } from "react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ToyStrip } from "@/components/toy-cluster";
import { loginPageHref, useSession } from "@/lib/session";
import { client } from "@/utils/orpc";

/** Keeps what the founder typed across the trip to the sign-in page. */
const DRAFT_KEY = "orca:start-draft";

interface Draft {
	idea: string;
	region: string;
	targetCustomer: string;
}

const EXAMPLE = {
	idea: "Scheduling tool for physiotherapy clinics",
	region: "France",
	targetCustomer: "Small clinics (2-5 physios)",
};

export default function NewResearchPage() {
	const router = useRouter();
	const [idea, setIdea] = useState("");
	const [region, setRegion] = useState("France");
	const [targetCustomer, setTargetCustomer] = useState("");
	const session = useSession();
	// Only when the server says sign-in is on and nobody is signed in; while the
	// check is loading (or failed) the server makes the final call.
	const needsSignIn = Boolean(session.data?.enabled && !session.data.user);

	const start = useMutation({
		mutationFn: () =>
			client.research.start({
				idea,
				region,
				targetCustomer: targetCustomer.trim() || undefined,
			}),
		onSuccess: ({ runId }) => router.push(`/run?id=${runId}`),
		onError: (error) =>
			toast.error(`Could not start the research: ${error.message}`),
	});

	// Back from sign-in: put the draft back in the form.
	useEffect(() => {
		const saved = window.sessionStorage.getItem(DRAFT_KEY);
		if (!saved) {
			return;
		}
		window.sessionStorage.removeItem(DRAFT_KEY);
		try {
			const draft = JSON.parse(saved) as Partial<Draft>;
			setIdea(draft.idea ?? "");
			setRegion(draft.region ?? "France");
			setTargetCustomer(draft.targetCustomer ?? "");
		} catch {
			// A broken draft is not worth an error; the form just starts empty.
		}
	}, []);

	const fillExample = () => {
		setIdea(EXAMPLE.idea);
		setRegion(EXAMPLE.region);
		setTargetCustomer(EXAMPLE.targetCustomer);
	};

	const onSubmit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (needsSignIn) {
			const draft: Draft = { idea, region, targetCustomer };
			window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
			router.push(loginPageHref("/new") as "/login");
			return;
		}
		start.mutate();
	};

	return (
		<main className="mx-auto w-full max-w-[640px] px-5 pt-8 pb-20 sm:pt-14">
			<ToyStrip className="pop-in mx-auto mb-6 w-full max-w-[320px]" />
			<h1
				className="pop-in text-center text-[40px] leading-[1.1] tracking-[-0.02em] sm:text-[54px]"
				style={{ "--pop-index": 1 } as CSSProperties}
			>
				New research
			</h1>
			<p
				className="pop-in text-muted-foreground mx-auto mt-4 max-w-[460px] text-center text-[15px] leading-normal"
				style={{ "--pop-index": 2 } as CSSProperties}
			>
				Tell Orca what to check. It plans 15 searches, reads about 40 pages and
				checks every quote against its source. You make the call.
			</p>

			<form
				aria-label="Start a research run"
				className="pop-in bg-surface mt-8 grid gap-5 rounded-[24px] p-5 sm:p-8"
				id="start"
				onSubmit={onSubmit}
				style={{ "--pop-index": 3 } as CSSProperties}
			>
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

				<div className="flex flex-col gap-3 sm:flex-row sm:items-center">
					<Button disabled={start.isPending} type="submit">
						{start.isPending ? "Planning searches…" : "Start research"}
						<ArrowRight aria-hidden="true" data-icon="inline-end" />
					</Button>
					<Button
						className="bg-background hover:bg-accent"
						onClick={fillExample}
						type="button"
						variant="outline"
					>
						<Sparkles aria-hidden="true" data-icon="inline-start" />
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
