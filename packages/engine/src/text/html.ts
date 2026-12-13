/**
 * Dependency-free HTML -> text conversion. It is deliberately simple
 * (regex-based) so it runs inside Cloudflare Workers' small CPU budget.
 * It is not a full HTML parser; it only needs readable sentences for quoting.
 */

const NAMED_ENTITIES: Record<string, string> = {
	amp: "&",
	lt: "<",
	gt: ">",
	quot: '"',
	apos: "'",
	nbsp: " ",
	ndash: "–",
	mdash: "—",
	hellip: "…",
	lsquo: "‘",
	rsquo: "’",
	ldquo: "“",
	rdquo: "”",
	laquo: "«",
	raquo: "»",
	euro: "€",
	pound: "£",
	copy: "©",
	reg: "®",
	trade: "™",
	middot: "·",
	bull: "•",
	eacute: "é",
	egrave: "è",
	ecirc: "ê",
	agrave: "à",
	acirc: "â",
	ccedil: "ç",
	ocirc: "ô",
	ucirc: "û",
	ugrave: "ù",
	icirc: "î",
	iuml: "ï",
	euml: "ë",
	Eacute: "É",
	Agrave: "À",
	uuml: "ü",
	ouml: "ö",
	auml: "ä",
	szlig: "ß",
	ntilde: "ñ",
};

const MAX_CODE_POINT = 0x10_ff_ff;

function fromCodePoint(code: number): string {
	return Number.isFinite(code) && code > 0 && code <= MAX_CODE_POINT
		? String.fromCodePoint(code)
		: "";
}

export function decodeEntities(input: string): string {
	return input.replace(
		/&(?<entity>#x[0-9a-f]+|#\d+|[a-z]+);/giu,
		(match, entity: string) => {
			if (entity[0] === "#") {
				const isHex = entity[1] === "x" || entity[1] === "X";
				return fromCodePoint(
					Number.parseInt(entity.slice(isHex ? 2 : 1), isHex ? 16 : 10)
				);
			}
			return NAMED_ENTITIES[entity] ?? match;
		}
	);
}

/** Removes all tags and decodes entities; for short fragments like titles. */
export function stripTags(fragment: string): string {
	return decodeEntities(fragment.replace(/<[^>]*>/gu, " "))
		.replace(/\s+/gu, " ")
		.trim();
}

const DROP_WITH_CONTENT =
	/<(?<tag>script|style|noscript|svg|template|iframe|head|canvas|select|button)\b[\s\S]*?<\/\k<tag>\s*>/giu;
const BOILERPLATE_BLOCKS =
	/<(?<tag>nav|footer|header|aside|form)\b[\s\S]*?<\/\k<tag>\s*>/giu;
const BLOCK_TAGS =
	/<\/?(?:p|div|section|article|main|li|ul|ol|tr|td|th|table|h[1-6]|blockquote|br|hr|dd|dt|figcaption|pre)\b[^>]*>/giu;
const TITLE = /<title[^>]*>(?<title>[\s\S]*?)<\/title>/iu;
const MAIN_REGIONS = [
	/<main\b[^>]*>(?<inner>[\s\S]*)<\/main>/iu,
	/<article\b[^>]*>(?<inner>[\s\S]*)<\/article>/iu,
];
const MIN_MAIN_CHARS = 500;
const MIN_LINE_CHARS = 2;

export function extractTitle(html: string): string {
	const title = TITLE.exec(html)?.groups?.title;
	return title ? stripTags(title) : "";
}

/** Returns the inner HTML of <main> or <article> when it holds most of the content. */
function pickMainRegion(html: string): string {
	for (const region of MAIN_REGIONS) {
		const inner = region.exec(html)?.groups?.inner;
		if (inner && stripTags(inner).length >= MIN_MAIN_CHARS) {
			return inner;
		}
	}
	return html;
}

/** Normalizes whitespace and removes repeated lines (menus, cookie banners repeated across blocks). */
export function cleanText(text: string): string {
	const seen = new Set<string>();
	const lines: string[] = [];
	for (const rawLine of text.split("\n")) {
		const line = rawLine.replace(/[ \t ]+/gu, " ").trim();
		if (line.length < MIN_LINE_CHARS || seen.has(line)) {
			continue;
		}
		seen.add(line);
		lines.push(line);
	}
	return lines.join("\n");
}

export function htmlToText(html: string): { title: string; text: string } {
	const title = extractTitle(html);
	let body = html
		.replace(/<!--[\s\S]*?-->/gu, " ")
		.replace(DROP_WITH_CONTENT, " ");
	body = pickMainRegion(body);
	const withoutBoilerplate = body.replace(BOILERPLATE_BLOCKS, " ");
	// If stripping nav/header/footer removed almost everything (some sites wrap content in <header>), keep it.
	if (stripTags(withoutBoilerplate).length >= MIN_MAIN_CHARS / 2) {
		body = withoutBoilerplate;
	}
	const text = decodeEntities(
		body.replace(BLOCK_TAGS, "\n").replace(/<[^>]*>/gu, " ")
	);
	return { title, text: cleanText(text) };
}
