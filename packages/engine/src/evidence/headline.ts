import type { Evidence, Strength } from "./types";
import { SPEND_BOXES } from "./types";

export type FounderVote = "relevant" | "not_relevant";
export type HeadlineVerdict = "yes" | "partly" | "no" | "not_enough_evidence";

const WEIGHT: Record<Strength, number> = { strong: 3, medium: 2, weak: 1 };
/** Fewer counted items than this and we refuse to call it. */
const MIN_ITEMS = 3;
const MIN_STRONG_FOR_YES = 2;
/**
 * Score as a share of all counted weight: +25% or more is "yes", -25% or less
 * is "no". Not higher because ≥30% of searches look for evidence against by
 * design, which pulls every score toward 0. Set from the 6-idea eval
 * (docs/evaluation.md); 0.4 called all six "partly".
 */
const VERDICT_SHARE = 0.25;
/** Below this share of weight against, warn that counter-evidence is thin. */
const THIN_AGAINST_SHARE = 0.2;
const MONTHLY = /month|mois|\bmo\b|mensuel/iu;
const CURRENCY_ALIASES: Record<string, string> = {
	"€": "EUR",
	EURO: "EUR",
	EUROS: "EUR",
	$: "USD",
	US$: "USD",
	DOLLAR: "USD",
	DOLLARS: "USD",
	"£": "GBP",
	POUND: "GBP",
	POUNDS: "GBP",
};

function normalizeCurrency(currency: string): string {
	const upper = currency.trim().toUpperCase();
	return CURRENCY_ALIASES[upper] ?? upper;
}

export interface Headline {
	/** Spend Map: items per box, split by stance. */
	boxes: Record<(typeof SPEND_BOXES)[number], { for: number; against: number }>;
	counted: number;
	excludedByFounder: number;
	/** Monthly prices found on paid tools, per currency. */
	monthlyPrices: {
		currency: string;
		min: number;
		max: number;
		count: number;
	}[];
	/** -1 (all against) to +1 (all for). */
	score: number;
	verdict: HeadlineVerdict;
	warnings: string[];
}

type Voted = Pick<Evidence, "stance" | "strength" | "spendBox" | "price"> & {
	founderVote?: FounderVote | null;
};

function monthlyPrices(items: readonly Voted[]): Headline["monthlyPrices"] {
	const byCurrency = new Map<string, number[]>();
	for (const e of items) {
		if (
			e.spendBox === "paid_tool" &&
			e.price &&
			MONTHLY.test(e.price.period) &&
			e.price.amount > 0
		) {
			const currency = normalizeCurrency(e.price.currency);
			byCurrency.set(currency, [
				...(byCurrency.get(currency) ?? []),
				e.price.amount,
			]);
		}
	}
	return [...byCurrency.entries()].map(([currency, amounts]) => ({
		currency,
		min: Math.min(...amounts),
		max: Math.max(...amounts),
		count: amounts.length,
	}));
}

function verdictFor(
	score: number,
	counted: number,
	strongFor: number
): HeadlineVerdict {
	if (counted < MIN_ITEMS) {
		return "not_enough_evidence";
	}
	if (score >= VERDICT_SHARE && strongFor >= MIN_STRONG_FOR_YES) {
		return "yes";
	}
	if (score <= -VERDICT_SHARE) {
		return "no";
	}
	return "partly";
}

/**
 * "Do they already pay?" computed by fixed rules: strong=3, medium=2, weak=1,
 * plus for "for" and minus for "against". Evidence the founder marked "not
 * relevant" is left out, so the headline moves as the founder reviews.
 */
export function computeHeadline(evidence: readonly Voted[]): Headline {
	const counted = evidence.filter((e) => e.founderVote !== "not_relevant");
	const boxes = Object.fromEntries(
		SPEND_BOXES.map((b) => [b, { for: 0, against: 0 }])
	) as Headline["boxes"];
	let total = 0;
	let net = 0;
	let against = 0;
	let strongFor = 0;
	for (const e of counted) {
		const weight = WEIGHT[e.strength];
		total += weight;
		net += e.stance === "for" ? weight : -weight;
		against += e.stance === "against" ? weight : 0;
		strongFor += e.stance === "for" && e.strength === "strong" ? 1 : 0;
		boxes[e.spendBox][e.stance] += 1;
	}
	const score = total === 0 ? 0 : net / total;
	const verdict = verdictFor(score, counted.length, strongFor);

	const warnings: string[] = [];
	if (counted.length > 0 && against / total < THIN_AGAINST_SHARE) {
		warnings.push(
			"Little evidence against was found. This may mean we searched badly, not that there is none."
		);
	}

	return {
		verdict,
		score,
		counted: counted.length,
		excludedByFounder: evidence.length - counted.length,
		boxes,
		monthlyPrices: monthlyPrices(counted),
		warnings,
	};
}
