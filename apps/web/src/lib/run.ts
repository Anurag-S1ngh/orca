import type { AppRouterClient } from "@orca/api/routers/index";

export type RunState = Awaited<ReturnType<AppRouterClient["research"]["get"]>>;
export type EvidenceItem = RunState["evidence"][number];
export type Headline = RunState["headline"];
export type Guess = NonNullable<RunState["progress"]["guess"]>["pays"];
export type Verdict = Headline["verdict"];

export const SPEND_BOX_LABELS = {
	paid_tool: { title: "Paid tool", hint: "They buy software or a service" },
	paid_person: {
		title: "Paid person",
		hint: "They pay staff, freelancers or agencies",
	},
	free_workaround: {
		title: "Free workaround",
		hint: "Paper, spreadsheets, free tools",
	},
	nothing: { title: "Nothing", hint: "They live with the problem" },
} as const;

export const VERDICT_TEXT: Record<Verdict, string> = {
	yes: "Mostly yes: they already pay to solve this",
	partly: "Partly: some pay, some don't",
	no: "Mostly no: little sign they pay",
	not_enough_evidence: "Not enough evidence to say",
};

export const GUESS_TEXT: Record<Guess, string> = {
	yes: "Yes, they already pay",
	partly: "Partly",
	no: "No, they don't pay",
};

export const SOURCE_TYPE_TEXT: Record<EvidenceItem["sourceType"], string> = {
	pricing_page: "Pricing page",
	review: "Review",
	job_ad: "Job ad",
	public_tender: "Public tender",
	forum: "Forum",
	news: "News",
	report: "Report",
	other: "Other",
};

const WWW_PREFIX = /^www\./u;

export function domainOf(url: string): string {
	try {
		return new URL(url).hostname.replace(WWW_PREFIX, "");
	} catch {
		return url;
	}
}

const GUESS_TO_VERDICT: Record<Guess, Verdict> = {
	yes: "yes",
	partly: "partly",
	no: "no",
};

/** "match" when the guess equals the evidence verdict, "near" when one step away. */
export function compareGuess(
	guess: Guess,
	verdict: Verdict
): "match" | "near" | "miss" | "unknown" {
	if (verdict === "not_enough_evidence") {
		return "unknown";
	}
	if (GUESS_TO_VERDICT[guess] === verdict) {
		return "match";
	}
	return guess === "partly" || verdict === "partly" ? "near" : "miss";
}

const MAX_SEGMENTS = 6;

/** Customer groups named in the evidence, with how much evidence says each pays. */
export function segmentsOf(
	evidence: readonly EvidenceItem[]
): { name: string; for: number; against: number }[] {
	const groups = new Map<
		string,
		{ name: string; for: number; against: number }
	>();
	for (const e of evidence) {
		if (!e.segment || e.founderVote === "not_relevant") {
			continue;
		}
		const key = e.segment.trim().toLowerCase();
		const group = groups.get(key) ?? {
			name: e.segment.trim(),
			for: 0,
			against: 0,
		};
		group[e.stance] += 1;
		groups.set(key, group);
	}
	return [...groups.values()]
		.sort((a, b) => b.for + b.against - (a.for + a.against))
		.slice(0, MAX_SEGMENTS);
}

export interface MarketMaths {
	currency: string;
	customers: number;
	monthlyPrice: number;
	sharePercent: number;
}

const MONTHS = 12;
const PERCENT = 100;

export function yearlyRevenue(m: MarketMaths): number {
	return m.customers * (m.sharePercent / PERCENT) * m.monthlyPrice * MONTHS;
}
