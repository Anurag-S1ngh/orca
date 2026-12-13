import { describe, expect, test } from "bun:test";
import { parseDuckDuckGoHtml } from "../src/search/duckduckgo";
import { cleanText, decodeEntities, htmlToText } from "../src/text/html";

describe("decodeEntities", () => {
	test("decodes named, decimal and hex entities", () => {
		expect(
			decodeEntities("Prix&nbsp;: 49&euro; &amp; plus &#233;t&#xE9;")
		).toBe("Prix : 49€ & plus été");
	});
	test("leaves unknown entities alone", () => {
		expect(decodeEntities("&unknown; ok")).toBe("&unknown; ok");
	});
});

describe("htmlToText", () => {
	const longParagraph =
		"Our plans start from €49 per month per practitioner. ".repeat(12);
	const html = `<!doctype html><html><head><title>Pricing &ndash; Agenda Kiné</title>
		<style>.x{color:red}</style><script>var tracking = "secret";</script></head>
		<body>
			<nav><a href="/">Home</a><a href="/pricing">Pricing</a></nav>
			<main>
				<h1>Simple pricing</h1>
				<p>${longParagraph}</p>
				<ul><li>Online booking</li><li>SMS reminders</li></ul>
			</main>
			<footer>© 2026 Agenda Kiné · Legal</footer>
		</body></html>`;

	test("keeps the main content and title", () => {
		const { title, text } = htmlToText(html);
		expect(title).toBe("Pricing – Agenda Kiné");
		expect(text).toContain("Simple pricing");
		expect(text).toContain("€49 per month per practitioner");
		expect(text).toContain("SMS reminders");
	});

	test("drops scripts, styles, navigation and footer", () => {
		const { text } = htmlToText(html);
		expect(text).not.toContain("tracking");
		expect(text).not.toContain("color:red");
		expect(text).not.toContain("Legal");
	});

	test("falls back to the whole body when there is no main element", () => {
		const { text } = htmlToText(
			"<body><div><p>Short page about invoices.</p></div></body>"
		);
		expect(text).toBe("Short page about invoices.");
	});
});

describe("cleanText", () => {
	test("collapses whitespace and removes repeated lines", () => {
		expect(
			cleanText("  Accept cookies \n\nHello   world\nAccept cookies\n")
		).toBe("Accept cookies\nHello world");
	});
});

describe("parseDuckDuckGoHtml", () => {
	const html = `
		<div class="result results_links result--ad"><a rel="nofollow" class="result__a" href="https://duckduckgo.com/y.js?ad_domain=x">Ad</a></div>
		<div class="result"><h2 class="result__title">
			<a rel="nofollow" class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.fr%2Ftarifs&amp;rut=abc">Tarifs <b>logiciel</b> kiné</a></h2>
			<a class="result__snippet" href="#">À partir de 49&nbsp;€ par mois</a>
		</div>
		<div class="result"><h2 class="result__title">
			<a rel="nofollow" class="result__a" href="https://forum.example.com/t/agenda">Agenda papier ?</a></h2>
		</div>`;

	test("unwraps redirect links, skips ads and reads snippets", () => {
		const results = parseDuckDuckGoHtml(html, 10);
		expect(results).toEqual([
			{
				url: "https://example.fr/tarifs",
				title: "Tarifs logiciel kiné",
				snippet: "À partir de 49 € par mois",
			},
			{
				url: "https://forum.example.com/t/agenda",
				title: "Agenda papier ?",
				snippet: "",
			},
		]);
	});

	test("respects maxResults", () => {
		expect(parseDuckDuckGoHtml(html, 1)).toHaveLength(1);
	});
});
