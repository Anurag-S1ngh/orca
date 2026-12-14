"use client";

import { Button } from "@orca/ui/components/button";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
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
					<a className="underline underline-offset-2" href={`#${id}`}>
						{domainOf(byId.get(id)?.url ?? "")}
					</a>
				</span>
			))}
			)
		</span>
	);
}

export function SynthesisPanel({
	run,
	setRun,
	locked,
}: {
	run: RunState;
	setRun: (update: (current: RunState) => RunState) => void;
	locked: boolean;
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

	if (write.isPending) {
		buttonLabel = "Writing…";
	}

	return (
		<section
			aria-labelledby="synthesis-title"
			className="rounded-lg border p-5"
		>
			<div className="flex flex-wrap items-center justify-between gap-3">
				<h2 className="font-medium" id="synthesis-title">
					Summary from the evidence
				</h2>
				{locked ? null : (
					<Button
						disabled={write.isPending}
						onClick={() => write.mutate()}
						size="sm"
						variant="outline"
					>
						{buttonLabel}
					</Button>
				)}
			</div>
			<p className="text-muted-foreground mt-1 text-sm">
				Written by the AI from checked quotes only. Every sentence links to its
				sources; sentences without a valid source are removed
				{synthesis?.droppedUncited
					? ` (${synthesis.droppedUncited} removed)`
					: ""}
				.
			</p>

			{synthesis ? (
				<div className="mt-4 grid gap-5 text-sm">
					<div>
						<h3 className="font-medium">Who already sells to them</h3>
						{synthesis.competitors.length === 0 ? (
							<p className="text-muted-foreground">
								No competitor named in the evidence.
							</p>
						) : (
							<ul className="mt-2 grid gap-1">
								{synthesis.competitors.map((c) => (
									<li key={c.name}>
										<strong>{c.name}</strong>
										{c.pricing ? ` · ${c.pricing}` : null}
										{c.complaint ? ` · ${c.complaint}` : null}
										<Sources ids={c.evidenceIds} run={run} />
									</li>
								))}
							</ul>
						)}
					</div>
					<div>
						<h3 className="font-medium">Gaps</h3>
						<ul className="mt-2 grid list-disc gap-1 pl-5">
							{synthesis.gaps.map((g) => (
								<li key={g.text}>
									{g.text}
									<Sources ids={g.evidenceIds} run={run} />
								</li>
							))}
						</ul>
					</div>
					<div className="bg-muted rounded-md p-4">
						<h3 className="font-medium">
							Devil's advocate: the case against the headline
						</h3>
						<ul className="mt-2 grid list-disc gap-1 pl-5">
							{synthesis.devilsAdvocate.map((d) => (
								<li key={d.text}>
									{d.text}
									<Sources ids={d.evidenceIds} run={run} />
								</li>
							))}
						</ul>
					</div>
				</div>
			) : (
				<p className="text-muted-foreground mt-3 text-sm">
					{write.isPending
						? "Writing the summary…"
						: "No summary yet. Free models can be busy; try writing it."}
				</p>
			)}
		</section>
	);
}
