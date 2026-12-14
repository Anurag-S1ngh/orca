"use client";

import { buttonVariants } from "@orca/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Plus } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { stageOf } from "@/components/run/use-pipeline";
import { DECISION_TEXT } from "@/lib/report";
import { loginPageHref, useSession } from "@/lib/session";
import { orpc } from "@/utils/orpc";

/** Plain-language state of a run, with a toy colour for its dot. */
const STATUS_LABEL = {
	decided: { label: "Decided", color: "bg-toy-green" },
	review: { label: "Ready to review", color: "bg-toy-blue" },
	researching: { label: "Researching", color: "bg-toy-yellow" },
} as const;

const statusOf = (status: string) => {
	const stage = stageOf(status);
	if (stage === "decided" || stage === "review") {
		return STATUS_LABEL[stage];
	}
	return STATUS_LABEL.researching;
};

const dateFormat = new Intl.DateTimeFormat(undefined, {
	day: "numeric",
	month: "short",
	year: "numeric",
});

const RunList = () => {
	const runs = useQuery(orpc.research.mine.queryOptions());

	if (runs.error) {
		return (
			<p className="text-destructive text-center" role="alert">
				Could not load your research: {runs.error.message}
			</p>
		);
	}
	const list = runs.data;
	if (!list) {
		return (
			<p className="text-muted-foreground text-center" role="status">
				Loading your research…
			</p>
		);
	}
	if (list.length === 0) {
		return (
			<div className="bg-surface rounded-[24px] p-8 text-center">
				<p className="text-[15px]">No research yet.</p>
				<p className="text-muted-foreground mt-1 text-sm">
					Runs you start while signed in are saved here.
				</p>
				<Link className={`${buttonVariants()} mt-5`} href="/new">
					<Plus aria-hidden="true" data-icon="inline-start" />
					New research
				</Link>
			</div>
		);
	}
	return (
		<ul className="grid gap-3">
			{list.map((run, index) => {
				const status = statusOf(run.status);
				return (
					<li
						className="pop-in"
						key={run.runId}
						style={{ "--pop-index": Math.min(index, 8) } as CSSProperties}
					>
						<Link
							className="bg-surface hover:bg-accent group focus-visible:outline-ring flex items-center gap-4 rounded-[20px] p-4 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 sm:p-5"
							href={`/run?id=${run.runId}`}
						>
							<div className="min-w-0 flex-1">
								<p className="font-heading truncate text-lg tracking-[-0.02em]">
									{run.idea}
								</p>
								<p className="text-muted-foreground mt-1 text-sm">
									{run.region}
									{run.targetCustomer ? ` · ${run.targetCustomer}` : null} ·{" "}
									{dateFormat.format(new Date(run.createdAt))}
								</p>
								<p className="mt-2 flex items-center gap-2 text-sm">
									<span
										aria-hidden="true"
										className={`size-2 rounded-full ${status.color}`}
									/>
									{run.decision ? DECISION_TEXT[run.decision] : status.label}
								</p>
							</div>
							<ArrowRight
								aria-hidden="true"
								className="text-muted-foreground size-5 shrink-0"
							/>
						</Link>
					</li>
				);
			})}
		</ul>
	);
};

const SignedOut = ({ enabled }: { enabled: boolean }) => (
	<div className="bg-surface rounded-[24px] p-8 text-center">
		<p className="text-[15px]">
			{enabled
				? "Sign in to see the research you've saved."
				: "Accounts are not switched on for this server."}
		</p>
		{enabled ? (
			<Link
				className={`${buttonVariants()} mt-5`}
				href={loginPageHref("/my-research") as "/login"}
			>
				Log in
			</Link>
		) : null}
	</div>
);

export default function MyResearchPage() {
	const session = useSession();
	let body = (
		<p className="text-muted-foreground text-center" role="status">
			Checking your sign-in…
		</p>
	);
	if (session.data?.user) {
		body = <RunList />;
	} else if (session.data) {
		body = <SignedOut enabled={session.data.enabled} />;
	} else if (session.isError) {
		body = (
			<p className="text-destructive text-center" role="alert">
				Could not check your sign-in: {session.error.message}
			</p>
		);
	}

	return (
		<main className="mx-auto w-full max-w-3xl px-5 pt-10 pb-20 sm:pt-16">
			<h1 className="pop-in text-center text-[40px] leading-[1.1] tracking-[-0.02em] sm:text-[54px]">
				My research
			</h1>
			<p className="text-muted-foreground mt-3 text-center text-[15px]">
				Every run you started while signed in.
			</p>
			<div className="mt-10">{body}</div>
		</main>
	);
}
