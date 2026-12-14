import type { RunState } from "./run";
import {
	GUESS_TEXT,
	SOURCE_TYPE_TEXT,
	SPEND_BOX_LABELS,
	VERDICT_TEXT,
	yearlyRevenue,
} from "./run";

export const DECISION_TEXT = {
	go: "Go: they pay, and I can do it better or cheaper",
	change_target: "Change the target: another customer group may pay",
	stop: "Stop: nobody pays and I can't see why that would change",
} as const;

/** Markdown report of a decided run: the founder's guess and decision next to the sourced evidence. */
export function buildReport(run: RunState): string {
	const { input, headline, progress, usage } = run;
	const counted = run.evidence.filter((e) => e.founderVote !== "not_relevant");
	const lines = [
		`# Orca market check: ${input.idea}`,
		"",
		`Region: ${input.region}${input.targetCustomer ? ` · Target customer: ${input.targetCustomer}` : ""}`,
		"",
		"## Do they already pay?",
		"",
		`**${VERDICT_TEXT[headline.verdict]}** (score ${headline.score.toFixed(2)}, ${headline.counted} checked quotes)`,
		"",
		...Object.entries(SPEND_BOX_LABELS).map(([box, label]) => {
			const c = headline.boxes[box as keyof typeof headline.boxes];
			return `- ${label.title}: ${c.for} for, ${c.against} against`;
		}),
		...headline.monthlyPrices.map(
			(p) =>
				`- Monthly prices: ${p.min}–${p.max} ${p.currency} (${p.count} sources)`
		),
		...headline.warnings.map((w) => `- ⚠ ${w}`),
		"",
		"## Founder's judgment",
		"",
		`- Guess before research: ${progress.guess ? GUESS_TEXT[progress.guess.pays] : "not recorded"}`,
	];
	if (progress.decision) {
		lines.push(
			`- Decision: ${DECISION_TEXT[progress.decision.choice]}`,
			`- Why: ${progress.decision.reason}`,
			`- What would change my mind: ${progress.decision.changeMyMind}`
		);
		if (progress.decision.target) {
			lines.push(`- Focus customer group: ${progress.decision.target}`);
		}
		const m = progress.decision.marketMaths;
		if (m) {
			lines.push(
				`- Market maths (founder's numbers): ${m.customers} customers × ${m.sharePercent}% × ${m.monthlyPrice} ${m.currency}/month × 12 = ${Math.round(yearlyRevenue(m))} ${m.currency}/year`
			);
		}
	}
	const { synthesis } = progress;
	if (synthesis) {
		const cite = (ids: string[]) =>
			` (${ids.length} source${ids.length > 1 ? "s" : ""})`;
		lines.push("", "## Who already sells to them", "");
		for (const c of synthesis.competitors) {
			lines.push(
				`- **${c.name}**${c.pricing ? ` · ${c.pricing}` : ""}${c.complaint ? ` · ${c.complaint}` : ""}${cite(c.evidenceIds)}`
			);
		}
		lines.push(
			"",
			"## Gaps",
			"",
			...synthesis.gaps.map((g) => `- ${g.text}${cite(g.evidenceIds)}`)
		);
		lines.push(
			"",
			"## Devil's advocate",
			"",
			...synthesis.devilsAdvocate.map(
				(d) => `- ${d.text}${cite(d.evidenceIds)}`
			)
		);
	}
	lines.push("", "## Evidence", "");
	for (const e of counted) {
		lines.push(
			`- **${e.strength}** · ${SPEND_BOX_LABELS[e.spendBox].title} · ${e.stance === "for" ? "for" : "against"} · ${SOURCE_TYPE_TEXT[e.sourceType]}`,
			`  > ${e.quote}`,
			`  ${e.url}`
		);
	}
	lines.push(
		"",
		"## How this was made",
		"",
		`${usage.searches} searches, ${usage.pages} pages, ${usage.aiCalls} AI calls (~${usage.inputTokens + usage.outputTokens} tokens) on free models. ` +
			`${progress.rejectedQuotes} AI quotes were rejected because they did not appear on the page. Evidence marked not relevant by the founder is left out.`,
		""
	);
	return lines.join("\n");
}

export function downloadText(filename: string, text: string): void {
	const url = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
	const link = document.createElement("a");
	link.href = url;
	link.download = filename;
	link.click();
	URL.revokeObjectURL(url);
}
