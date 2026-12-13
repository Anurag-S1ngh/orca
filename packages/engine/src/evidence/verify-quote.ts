const COMBINING_MARKS = /\p{M}/gu;
const QUOTE_MARKS = /[‘’‚‛′`´]/gu;
const DOUBLE_QUOTE_MARKS = /[“”„‟″«»]/gu;
const DASHES = /[‐‑‒–—―]/gu;
const EDGE_PUNCTUATION = /^[^\p{L}\p{N}€$£%]+|[^\p{L}\p{N}€$£%]+$/gu;
const WHITESPACE = /\s+/u;
const HAS_DIGIT = /\d/u;

/** A quote shorter than this proves nothing on its own ("Yes, it works"). */
export const MIN_QUOTE_TOKENS = 4;
/** Share of the quote's words that must appear in one page window. */
export const MATCH_THRESHOLD = 0.95;

/** Lowercase, strip accents, unify quote marks and dashes, trim punctuation at the edges. */
function normalizeToken(token: string): string {
	return token
		.normalize("NFKD")
		.replace(COMBINING_MARKS, "")
		.toLowerCase()
		.replace(QUOTE_MARKS, "'")
		.replace(DOUBLE_QUOTE_MARKS, '"')
		.replace(DASHES, "-")
		.replace(EDGE_PUNCTUATION, "");
}

function tokenize(text: string): { original: string; normal: string }[] {
	return text
		.split(WHITESPACE)
		.map((original) => ({ original, normal: normalizeToken(original) }))
		.filter((t) => t.normal.length > 0);
}

/** Normalized words of a text, as used for matching. */
export function quoteWords(text: string): string[] {
	return tokenize(text).map((t) => t.normal);
}

function countTokens(tokens: readonly string[]): Map<string, number> {
	const counts = new Map<string, number>();
	for (const t of tokens) {
		counts.set(t, (counts.get(t) ?? 0) + 1);
	}
	return counts;
}

export type QuoteCheck =
	| { verified: true; quote: string; score: number }
	| { verified: false; reason: string; score: number };

/**
 * Checks that a quote really appears on the page. Slides a window the size
 * of the quote over the page and keeps the best word overlap, so small
 * differences (accents, curly quotes, a dropped comma) still match but an
 * invented or paraphrased sentence does not. On success, returns the page's
 * own wording so the founder always sees the source text, not the model's.
 */
export function verifyQuote(quote: string, pageText: string): QuoteCheck {
	const quoteTokens = tokenize(quote);
	if (quoteTokens.length < MIN_QUOTE_TOKENS) {
		return {
			verified: false,
			reason: "Quote too short to prove anything",
			score: 0,
		};
	}
	const pageTokens = tokenize(pageText);
	const size = quoteTokens.length;
	if (pageTokens.length < size) {
		return { verified: false, reason: "Quote not found on the page", score: 0 };
	}

	const wanted = countTokens(quoteTokens.map((t) => t.normal));
	const window = new Map<string, number>();
	let overlap = 0;
	const add = (token: string) => {
		const have = window.get(token) ?? 0;
		if (have < (wanted.get(token) ?? 0)) {
			overlap += 1;
		}
		window.set(token, have + 1);
	};
	const remove = (token: string) => {
		const have = window.get(token) ?? 0;
		if (have <= (wanted.get(token) ?? 0)) {
			overlap -= 1;
		}
		window.set(token, have - 1);
	};

	let best = 0;
	let bestStart = 0;
	for (let i = 0; i < pageTokens.length; i += 1) {
		add(pageTokens[i]?.normal ?? "");
		if (i >= size) {
			remove(pageTokens[i - size]?.normal ?? "");
		}
		if (i >= size - 1 && overlap > best) {
			best = overlap;
			bestStart = i - size + 1;
		}
	}

	const score = best / size;
	if (score < MATCH_THRESHOLD) {
		return { verified: false, reason: "Quote not found on the page", score };
	}
	const matched = pageTokens.slice(bestStart, bestStart + size);
	const matchedWords = new Set(matched.map((t) => t.normal));
	const numbersDiffer = quoteTokens.some(
		(t) => HAS_DIGIT.test(t.normal) && !matchedWords.has(t.normal)
	);
	if (numbersDiffer) {
		return {
			verified: false,
			reason: "A number in the quote differs from the page",
			score,
		};
	}
	const pageWording = matched.map((t) => t.original).join(" ");
	return { verified: true, quote: pageWording, score };
}
