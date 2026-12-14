import type { Headline } from "@/lib/run";
import { SPEND_BOX_LABELS, VERDICT_TEXT } from "@/lib/run";

const BOXES = Object.entries(SPEND_BOX_LABELS) as [
	keyof Headline["boxes"],
	(typeof SPEND_BOX_LABELS)[keyof typeof SPEND_BOX_LABELS],
][];

export function HeadlinePanel({ headline }: { headline: Headline }) {
	return (
		<section aria-labelledby="headline-title" className="rounded-lg border p-5">
			<p className="text-muted-foreground text-sm">Do they already pay?</p>
			<h2
				className="mt-1 text-2xl font-semibold tracking-tight"
				id="headline-title"
			>
				{VERDICT_TEXT[headline.verdict]}
			</h2>
			<p className="text-muted-foreground mt-1 text-sm">
				Computed by fixed rules from {headline.counted} checked quotes (strong =
				3, medium = 2, weak = 1).
				{headline.excludedByFounder > 0 &&
					` You left out ${headline.excludedByFounder}.`}
			</p>

			<div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
				{BOXES.map(([box, label]) => {
					const counts = headline.boxes[box];
					return (
						<div className="bg-muted rounded-md p-3" key={box}>
							<p className="text-sm font-medium">{label.title}</p>
							<p className="text-muted-foreground text-xs">{label.hint}</p>
							<p className="mt-2 font-mono text-sm">
								<span title="supports: they pay">{counts.for} for</span>
								{" · "}
								<span title="contradicts: they pay">
									{counts.against} against
								</span>
							</p>
						</div>
					);
				})}
			</div>

			{headline.monthlyPrices.length > 0 && (
				<p className="mt-4 text-sm">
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
					className="mt-3 rounded-md border border-dashed p-3 text-sm"
					key={w}
					role="note"
				>
					{w}
				</p>
			))}
		</section>
	);
}
