import { describe, expect, test } from "bun:test";
import { Budget, DEFAULT_BUDGET } from "../src/budget";
import {
	extractEvidence,
	sourceDiversityWarning,
} from "../src/evidence/extract-evidence";
import type { Evidence } from "../src/evidence/types";
import { MemoryRunLog } from "../src/run-log";
import type { PageText, ResearchInput } from "../src/types";
import { scriptedCandidate } from "./helpers";

const EVIDENCE_ID = /^ev_[0-9a-f]{12}$/u;
const input: ResearchInput = {
	idea: "Scheduling tool for physiotherapy clinics",
	region: "France",
};

function page(url: string, text: string, publishedDate?: string): PageText {
	return {
		url,
		title: "T",
		text,
		source: "fetched",
		truncated: false,
		queryIds: ["q01"],
		publishedDate,
	};
}

const pricing = page(
	"https://agenda.fr/tarifs",
	"Nos offres démarrent à 49 € par mois et par praticien, sans engagement."
);
const forum = page(
	"https://forum.fr/t/1",
	"Honnêtement on utilise un agenda papier au cabinet, ça marche très bien et c'est gratuit."
);

function item(overrides: Record<string, unknown>) {
	return {
		page: 1,
		quote: "",
		sourceType: "pricing_page",
		spendBox: "paid_tool",
		stance: "for",
		aboutTargetCustomer: true,
		segment: "",
		price: null,
		...overrides,
	};
}

const answer = (items: unknown[]) => JSON.stringify({ items });

describe("extractEvidence", () => {
	test("keeps verified quotes, rejects invented ones and scores strength in code", async () => {
		const model = scriptedCandidate([
			answer([
				item({
					quote: "Nos offres démarrent à 49 € par mois et par praticien",
					price: { amount: 49, currency: "EUR", period: "month" },
				}),
				item({
					page: 2,
					quote: "on utilise un agenda papier au cabinet, ça marche très bien",
					sourceType: "forum",
					spendBox: "free_workaround",
					stance: "against",
				}),
				item({
					quote: "Tous les kinés de France utilisent notre outil chaque jour",
				}),
				item({ page: 9, quote: "page that does not exist in this batch" }),
			]),
		]);
		const result = await extractEvidence({
			pages: [pricing, forum],
			input,
			candidates: [model],
			budget: new Budget(DEFAULT_BUDGET),
			log: new MemoryRunLog(),
		});

		expect(result.evidence).toHaveLength(2);
		const [paid, workaround] = result.evidence;
		expect(paid).toMatchObject({
			url: pricing.url,
			strength: "strong",
			spendBox: "paid_tool",
			price: { amount: 49 },
		});
		expect(paid?.id).toMatch(EVIDENCE_ID);
		expect(workaround).toMatchObject({
			strength: "weak",
			stance: "against",
			segment: undefined,
		});
		expect(result.rejected).toEqual([
			{
				url: pricing.url,
				quote: "Tous les kinés de France utilisent notre outil chaque jour",
				reason: "Quote not found on the page",
			},
		]);
		expect(result.failedUrls).toEqual([]);
	});

	test("removes the same quote returned twice", async () => {
		const quote = "Nos offres démarrent à 49 € par mois et par praticien";
		const result = await extractEvidence({
			pages: [pricing],
			input,
			candidates: [
				scriptedCandidate([answer([item({ quote }), item({ quote })])]),
			],
			budget: new Budget(DEFAULT_BUDGET),
			log: new MemoryRunLog(),
		});
		expect(result.evidence).toHaveLength(1);
	});

	test("keeps only the longer of two overlapping quotes from one page", async () => {
		const result = await extractEvidence({
			pages: [pricing],
			input,
			candidates: [
				scriptedCandidate([
					answer([
						item({ quote: "démarrent à 49 € par mois et par praticien" }),
						item({
							quote:
								"Nos offres démarrent à 49 € par mois et par praticien, sans engagement.",
						}),
					]),
				]),
			],
			budget: new Budget(DEFAULT_BUDGET),
			log: new MemoryRunLog(),
		});
		expect(result.evidence.map((e) => e.quote)).toEqual([
			"Nos offres démarrent à 49 € par mois et par praticien, sans engagement.",
		]);
	});

	test("sends 4 pages per call and records pages of failed batches", async () => {
		const pages = Array.from({ length: 6 }, (_, i) =>
			page(`https://site${i}.fr`, pricing.text)
		);
		const budget = new Budget(DEFAULT_BUDGET);
		const result = await extractEvidence({
			pages,
			input,
			candidates: [scriptedCandidate([answer([]), new Error("overloaded")])],
			budget,
			log: new MemoryRunLog(),
		});
		expect(result.failedUrls).toEqual(["https://site4.fr", "https://site5.fr"]);
		expect(budget.snapshot().aiCalls).toBe(2);
	});

	test("stops when the AI-call budget runs out", async () => {
		const pages = Array.from({ length: 8 }, (_, i) =>
			page(`https://site${i}.fr`, pricing.text)
		);
		const result = await extractEvidence({
			pages,
			input,
			candidates: [scriptedCandidate([answer([])])],
			budget: new Budget({ ...DEFAULT_BUDGET, aiCalls: 1 }),
			log: new MemoryRunLog(),
		});
		expect(result.failedUrls).toHaveLength(4);
	});
});

describe("sourceDiversityWarning", () => {
	const ev = (url: string) => ({ url }) as Evidence;

	test("warns when one site supplies most evidence", () => {
		const warning = sourceDiversityWarning([
			ev("https://a.com/1"),
			ev("https://a.com/2"),
			ev("https://a.com/3"),
			ev("https://b.com"),
		]);
		expect(warning).toContain("3 of 4");
		expect(warning).toContain("a.com");
	});

	test("stays quiet for balanced or tiny sets", () => {
		expect(
			sourceDiversityWarning([
				ev("https://a.com"),
				ev("https://b.com"),
				ev("https://c.com"),
				ev("https://d.com"),
			])
		).toBeUndefined();
		expect(sourceDiversityWarning([ev("https://a.com")])).toBeUndefined();
	});
});
