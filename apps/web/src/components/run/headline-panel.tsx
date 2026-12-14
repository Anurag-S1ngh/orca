import type { CSSProperties } from "react";
import { RollingNumber } from "@/components/motion";
import type { Headline } from "@/lib/run";
import { SPEND_BOX_COLOR, SPEND_BOX_LABELS, VERDICT_TEXT } from "@/lib/run";

const BOXES = Object.entries(SPEND_BOX_LABELS) as [
	keyof Headline["boxes"],
	(typeof SPEND_BOX_LABELS)[keyof typeof SPEND_BOX_LABELS],
][];

export function HeadlinePanel({ headline }: { headline: Headline }) {
	return (
		<section
			aria-labelledby="headline-title"
			className="pop-in bg-surface scroll-mt-36 rounded-[24px] p-5 text-center sm:p-8 lg:-mx-24 lg:p-10 xl:-mx-32"
			id="result"
		>
			<p className="text-muted-foreground text-sm">Do they already pay?</p>
			<h2
				className="mt-2 text-[32px] leading-[1.1] tracking-[-0.02em] sm:text-[44px]"
				id="headline-title"
			>
				{VERDICT_TEXT[headline.verdict]}
			</h2>
			<p className="text-muted-foreground mx-auto mt-3 max-w-[460px] text-sm lg:max-w-[600px]">
				Computed by fixed rules from {headline.counted} checked quotes (strong =
				3, medium = 2, weak = 1).
				{headline.excludedByFounder > 0 &&
					` You left out ${headline.excludedByFounder}.`}
			</p>

			<div className="mt-6 grid grid-cols-2 gap-3 text-left lg:grid-cols-4">
				{BOXES.map(([box, label], index) => {
					const counts = headline.boxes[box];
					return (
						<div
							className="pop-in"
							key={box}
							style={{ "--pop-index": index + 1 } as CSSProperties}
						>
							<div className="bg-background soft-shadow h-full rounded-[20px] p-4">
								<p className="flex items-center gap-2 text-sm font-medium">
									<span
										aria-hidden="true"
										className={`size-2.5 shrink-0 rounded-full ${SPEND_BOX_COLOR[box]}`}
									/>
									{label.title}
								</p>
								<p className="text-muted-foreground mt-1 text-xs">
									{label.hint}
								</p>
								<p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
									<span
										className="flex items-baseline gap-1.5"
										title="supports: they pay"
									>
										<RollingNumber
											className="font-heading text-2xl leading-none"
											value={counts.for}
										/>{" "}
										<span className="text-muted-foreground">for</span>
									</span>
									<span
										className="flex items-baseline gap-1.5"
										title="contradicts: they pay"
									>
										<RollingNumber
											className="font-heading text-2xl leading-none"
											value={counts.against}
										/>{" "}
										<span className="text-muted-foreground">against</span>
									</span>
								</p>
							</div>
						</div>
					);
				})}
			</div>

			{headline.monthlyPrices.length > 0 && (
				<p className="mt-5 text-sm">
					Monthly prices found:{" "}
					{headline.monthlyPrices
						.map(
							(p) =>
								`${p.min === p.max ? p.min : `${p.min}–${p.max}`} ${p.currency} (${p.count})`
						)
						.join(", ")}
				</p>
			)}
			{headline.warnings.map((w) => (
				<p
					className="bg-toy-yellow/30 mt-3 rounded-[20px] px-4 py-3 text-left text-sm"
					key={w}
					role="note"
				>
					{w}
				</p>
			))}
		</section>
	);
}
