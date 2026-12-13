import type { Evidence, Strength } from "./types";

/** Money or time lost, in the quote itself: what makes a forum complaint count. */
const MONEY_OR_TIME =
	/[€$£]|\d+\s?(?:eur|euros?|usd|dollars?|gbp|k\b)|per (?:month|year|hour)|par (?:mois|an|heure)|\/(?:mo|month|mois)\b|\b\d+\s?(?:hours?|heures?|h)\b/iu;
const STALE_AFTER_YEARS = 3;
const MS_PER_YEAR = 365.25 * 24 * 60 * 60 * 1000;
const ORDER: readonly Strength[] = ["weak", "medium", "strong"];

type StrengthInput = Pick<
	Evidence,
	"sourceType" | "aboutTargetCustomer" | "quote" | "publishedDate"
>;

function baseStrength(e: StrengthInput): Strength {
	switch (e.sourceType) {
		case "pricing_page":
		case "review":
			return e.aboutTargetCustomer ? "strong" : "medium";
		case "job_ad":
		case "public_tender":
			return "medium";
		case "forum":
			return MONEY_OR_TIME.test(e.quote) ? "medium" : "weak";
		default:
			return "weak";
	}
}

function isStale(publishedDate: string | undefined, now: Date): boolean {
	if (!publishedDate) {
		return false;
	}
	const published = Date.parse(publishedDate);
	return (
		Number.isFinite(published) &&
		now.getTime() - published > STALE_AFTER_YEARS * MS_PER_YEAR
	);
}

/**
 * Plain rules, so the same evidence always gets the same strength and the
 * founder can see why. Older than 3 years drops one level.
 */
export function scoreStrength(
	e: StrengthInput,
	now: Date = new Date()
): Strength {
	const base = baseStrength(e);
	if (!isStale(e.publishedDate, now)) {
		return base;
	}
	return ORDER[Math.max(0, ORDER.indexOf(base) - 1)] ?? "weak";
}
