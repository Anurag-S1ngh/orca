"use client";

import { buttonVariants } from "@orca/ui/components/button";
import { cn } from "@orca/ui/lib/utils";
import { ArrowDown, Search } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { useEffect } from "react";
import { toast } from "sonner";
import { HeroStage } from "@/components/hero-stage";
import { Landing } from "@/components/landing";
import { ToyCluster, ToyStrip } from "@/components/toy-cluster";

/** One headline word that rises in after the ones before it. */
const Word = ({ index, children }: { index: number; children: string }) => (
	<span
		className="word-rise"
		style={{ "--word-index": index } as CSSProperties}
	>
		{children}
	</span>
);

export default function HomePage() {
	// AuthKit sends the browser back with ?signin=failed when sign-in didn't finish.
	useEffect(() => {
		const url = new URL(window.location.href);
		if (url.searchParams.get("signin") === "failed") {
			toast.error("Sign-in didn't finish. Please try again.");
			url.searchParams.delete("signin");
			window.history.replaceState(null, "", url);
		}
	}, []);

	return (
		<main className="w-full overflow-x-clip">
			<HeroStage className="xl:flex xl:min-h-[min(760px,calc(100svh-72px))] xl:items-center">
				<ToyCluster
					className="absolute inset-y-0 left-0 hidden h-full w-[calc(50%-330px)] xl:block"
					side="left"
				/>
				<ToyCluster
					className="absolute inset-y-0 right-0 hidden h-full w-[calc(50%-330px)] xl:block"
					side="right"
				/>
				<div className="relative mx-auto flex max-w-[660px] flex-col items-center px-5 pt-6 pb-16 text-center sm:pt-10 xl:py-20">
					<ToyStrip className="mb-4 w-full max-w-[420px] xl:hidden" />
					<h1 className="text-[38px] leading-[1.05] tracking-[-0.03em] text-balance sm:text-[60px] lg:text-[76px]">
						<Word index={0}>Would</Word> <Word index={1}>Customers</Word> <br />
						<Word index={2}>Pay?</Word>
					</h1>
					<p
						className="pop-in text-muted-foreground mt-6 max-w-[440px] text-base leading-normal"
						style={{ "--pop-index": 1 } as CSSProperties}
					>
						Find out if customers already pay to solve the problem. Every claim
						comes with a source.
					</p>
					<div
						className="pop-in mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row"
						style={{ "--pop-index": 2 } as CSSProperties}
					>
						<Link className={cn(buttonVariants({ size: "lg" }))} href="/new">
							<Search aria-hidden="true" data-icon="inline-start" />
							Start research
						</Link>
						<Link
							className={cn(buttonVariants({ size: "lg", variant: "outline" }))}
							href={{ pathname: "/", hash: "how-it-works" }}
						>
							<ArrowDown aria-hidden="true" data-icon="inline-start" />
							See how it works
						</Link>
					</div>
				</div>
			</HeroStage>

			<Landing />
		</main>
	);
}
