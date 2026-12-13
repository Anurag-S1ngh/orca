import { expect, test } from "bun:test";
import { scoreStrength } from "../src/evidence/strength";

const now = new Date("2026-12-14");
const base = {
	aboutTargetCustomer: true,
	quote: "Some sentence from the page",
	publishedDate: undefined,
};

test.each([
	["pricing_page", true, "strong"],
	["pricing_page", false, "medium"],
	["review", true, "strong"],
	["review", false, "medium"],
	["job_ad", true, "medium"],
	["public_tender", false, "medium"],
	["news", true, "weak"],
	["report", true, "weak"],
	["other", true, "weak"],
] as const)(
	"%s (about target: %s) is %s",
	(sourceType, aboutTargetCustomer, expected) => {
		expect(
			scoreStrength({ ...base, sourceType, aboutTargetCustomer }, now)
		).toBe(expected);
	}
);

test("a forum post counts as medium only when it mentions money or time", () => {
	expect(
		scoreStrength(
			{
				...base,
				sourceType: "forum",
				quote: "I pay 30€ per month and hate it",
			},
			now
		)
	).toBe("medium");
	expect(
		scoreStrength(
			{ ...base, sourceType: "forum", quote: "on perd 5 heures par semaine" },
			now
		)
	).toBe("medium");
	expect(
		scoreStrength(
			{
				...base,
				sourceType: "forum",
				quote: "scheduling is annoying honestly",
			},
			now
		)
	).toBe("weak");
});

test("sources older than 3 years drop one level", () => {
	const old = {
		...base,
		sourceType: "pricing_page" as const,
		publishedDate: "2021-06-01",
	};
	expect(scoreStrength(old, now)).toBe("medium");
	expect(scoreStrength({ ...old, sourceType: "news" as const }, now)).toBe(
		"weak"
	);
	expect(
		scoreStrength(
			{ ...old, publishedDate: "Tue, 11 Mar 2025 17:00:00 GMT" },
			now
		)
	).toBe("strong");
	expect(scoreStrength({ ...old, publishedDate: "not a date" }, now)).toBe(
		"strong"
	);
});
