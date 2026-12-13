import { describe, expect, test } from "bun:test";
import { verifyQuote } from "../src/evidence/verify-quote";

const page = `Tarifs
Nos offres démarrent à 49 € par mois et par praticien, sans engagement.
Les cabinets de kinésithérapie économisent en moyenne 5 heures par semaine.
"We just use a paper diary, it works fine," says one physio in Lyon.`;

describe("verifyQuote", () => {
	test("accepts an exact quote", () => {
		const result = verifyQuote(
			"Nos offres démarrent à 49 € par mois et par praticien, sans engagement.",
			page
		);
		expect(result.verified).toBe(true);
		expect(result.score).toBe(1);
	});

	test("accepts small formatting differences and returns the page's own wording", () => {
		const result = verifyQuote(
			"“We just use a paper diary, it works fine” says one physio",
			page
		);
		expect(result).toMatchObject({ verified: true });
		if (result.verified) {
			expect(result.quote).toBe(
				'"We just use a paper diary, it works fine," says one physio'
			);
		}
	});

	test("accepts missing accents", () => {
		expect(
			verifyQuote(
				"Les cabinets de kinesitherapie economisent en moyenne 5 heures",
				page
			).verified
		).toBe(true);
	});

	test("rejects an invented quote", () => {
		const result = verifyQuote(
			"Most clinics would happily pay 200 euros per month",
			page
		);
		expect(result).toMatchObject({
			verified: false,
			reason: "Quote not found on the page",
		});
	});

	test("rejects a quote with a changed number", () => {
		expect(
			verifyQuote(
				"Nos offres démarrent à 19 € par mois et par praticien, sans engagement.",
				page
			).verified
		).toBe(false);
	});

	test("rejects a long quote where only the price changed", () => {
		const longPage = `${"Clinics told us they compare several tools before choosing one every year. ".repeat(2)}Our plan costs 49 euros per month.`;
		const quote = `${"Clinics told us they compare several tools before choosing one every year. ".repeat(2)}Our plan costs 19 euros per month.`;
		expect(verifyQuote(quote, longPage)).toMatchObject({
			verified: false,
			reason: "A number in the quote differs from the page",
		});
	});

	test("rejects a paraphrase that mixes two sentences", () => {
		expect(
			verifyQuote("Nos offres économisent en moyenne 5 heures par mois", page)
				.verified
		).toBe(false);
	});

	test("rejects quotes too short to prove anything", () => {
		expect(verifyQuote("sans engagement mensuel", page)).toMatchObject({
			verified: false,
			reason: "Quote too short to prove anything",
		});
	});
});
