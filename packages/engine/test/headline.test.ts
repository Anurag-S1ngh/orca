import { describe, expect, test } from "bun:test";
import { computeHeadline } from "../src/evidence/headline";

type Item = Parameters<typeof computeHeadline>[0][number];

const item = (overrides: Partial<Item> = {}): Item => ({
	stance: "for",
	strength: "strong",
	spendBox: "paid_tool",
	price: undefined,
	...overrides,
});

describe("computeHeadline", () => {
	test("says yes with strong paid evidence and warns when counter-evidence is thin", () => {
		const h = computeHeadline([
			item(),
			item(),
			item({ strength: "medium", spendBox: "paid_person" }),
		]);
		expect(h.verdict).toBe("yes");
		expect(h.score).toBe(1);
		expect(h.boxes.paid_tool).toEqual({ for: 2, against: 0 });
		expect(h.boxes.paid_person).toEqual({ for: 1, against: 0 });
		expect(h.warnings[0]).toContain("Little evidence against");
	});

	test("needs two strong items for a yes", () => {
		expect(
			computeHeadline([
				item(),
				item({ strength: "medium" }),
				item({ strength: "medium" }),
			]).verdict
		).toBe("partly");
	});

	test("says no when evidence against dominates", () => {
		const against = item({ stance: "against", spendBox: "free_workaround" });
		expect(
			computeHeadline([against, against, item({ strength: "weak" })]).verdict
		).toBe("no");
	});

	test("says partly on mixed evidence", () => {
		const h = computeHeadline([
			item(),
			item(),
			item({ stance: "against" }),
			item({ stance: "against", strength: "medium" }),
		]);
		expect(h.verdict).toBe("partly");
		expect(h.warnings).toEqual([]);
	});

	test("refuses to call it with too little evidence", () => {
		expect(computeHeadline([item(), item()]).verdict).toBe(
			"not_enough_evidence"
		);
		expect(computeHeadline([]).verdict).toBe("not_enough_evidence");
	});

	test("founder votes move the headline", () => {
		const items = [
			item(),
			item(),
			item({ stance: "against" }),
			item({ stance: "against" }),
			item({ stance: "against" }),
		];
		expect(computeHeadline(items).verdict).toBe("partly");
		const voted = items.map((e, i) =>
			i >= 2 ? { ...e, founderVote: "not_relevant" as const } : e
		);
		const h = computeHeadline(voted);
		expect(h.excludedByFounder).toBe(3);
		expect(h.verdict).toBe("not_enough_evidence");
	});

	test("summarises monthly prices of paid tools per currency", () => {
		const h = computeHeadline([
			item({ price: { amount: 24, currency: "eur", period: "month" } }),
			item({ price: { amount: 59, currency: "€", period: "par mois" } }),
			item({ price: { amount: 30, currency: "euros", period: "month" } }),
			item({ price: { amount: 300, currency: "EUR", period: "year" } }),
			item({
				spendBox: "paid_person",
				price: { amount: 2000, currency: "EUR", period: "month" },
			}),
		]);
		expect(h.monthlyPrices).toEqual([
			{ currency: "EUR", min: 24, max: 59, count: 3 },
		]);
	});
});
