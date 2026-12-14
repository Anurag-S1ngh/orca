import { Button } from "@orca/ui/components/button";
import { Info } from "lucide-react";

/** Planner warnings and pages to retry, gathered in one compact card instead of a stack of banners. */
export function RunNotes({
	warnings,
	failedPages,
	running,
	summarising,
	onRetryFailed,
}: {
	warnings: string[];
	failedPages: number;
	running: boolean;
	/** The background summary is being written (running, but not analysing pages). */
	summarising: boolean;
	onRetryFailed: () => void;
}) {
	const count = warnings.length + (failedPages > 0 ? 1 : 0);
	if (count === 0) {
		return null;
	}
	return (
		<aside
			aria-label="Notes on this run"
			className="bg-toy-yellow/25 rounded-[20px] px-4 py-3.5 text-sm sm:px-5"
		>
			<p className="flex items-center gap-2 font-medium">
				<Info aria-hidden="true" className="size-4 shrink-0" />
				{count === 1 ? "1 note on this run" : `${count} notes on this run`}
			</p>
			<ul className="mt-2 grid gap-2 pl-6">
				{warnings.map((warning) => (
					<li className="list-disc" key={warning} role="note">
						{warning}
					</li>
				))}
				{failedPages > 0 ? (
					<li className="list-disc" role="note">
						<span>
							{failedPages} pages could not be analysed because the free AI
							models were busy. The headline uses the rest.
						</span>{" "}
						<Button
							className="bg-background hover:bg-accent mt-2 sm:mt-0 sm:ml-1"
							disabled={running}
							onClick={onRetryFailed}
							size="sm"
							variant="outline"
						>
							{running && !summarising ? "Analysing…" : "Try these pages again"}
						</Button>
					</li>
				) : null}
			</ul>
		</aside>
	);
}
