import { describe, expect, test } from "bun:test";
import { Budget, DEFAULT_BUDGET } from "../src/budget";
import {
	allocateQueries,
	enforcePlanRules,
	MIN_AGAINST_SHARE,
	planCounterQueries,
	planQueries,
} from "../src/planner/plan-queries";
import { MemoryRunLog } from "../src/run-log";
import type { ResearchInput } from "../src/types";
import { QUERY_GOALS } from "../src/types";
import { scriptedCandidate } from "./helpers";

const input: ResearchInput = {
	idea: "Scheduling tool for physiotherapy clinics",
	region: "France",
	targetCustomer: "Small clinics",
};

describe("allocateQueries", () => {
	for (const total of [4, 7, 10, 15, 20]) {
		test(`splits ${total} searches with at least 30% against`, () => {
			const allocation = allocateQueries(total);
			const sum = QUERY_GOALS.reduce((acc, g) => acc + allocation[g], 0);
			expect(sum).toBe(total);
			expect(allocation.against).toBeGreaterThanOrEqual(
				Math.ceil(total * MIN_AGAINST_SHARE)
			);
		});
	}

	test("default split for 15 searches", () => {
		expect(allocateQueries(15)).toEqual({
			paid_tool: 4,
			paid_person: 2,
			workaround: 2,
			against: 5,
			customers: 2,
		});
	});
});

describe("enforcePlanRules", () => {
	test("removes duplicates and fills missing goals from templates", () => {
		const allocation = allocateQueries(15);
		const { queries, warnings } = enforcePlanRules(
			input,
			[
				{
					goal: "paid_tool",
					query: "logiciel agenda kiné prix",
					language: "fr",
					rationale: "r",
				},
				{
					goal: "paid_tool",
					query: "Logiciel  agenda KINÉ prix",
					language: "fr",
					rationale: "dup",
				},
			],
			allocation,
			"fr"
		);
		expect(queries).toHaveLength(15);
		expect(new Set(queries.map((q) => q.query.toLowerCase())).size).toBe(15);
		expect(queries.filter((q) => q.goal === "against")).toHaveLength(5);
		expect(queries[0]?.id).toBe("q01");
		expect(warnings.some((w) => w.includes("templates"))).toBe(true);
		expect(warnings.some((w) => w.includes("local language"))).toBe(true);
	});

	test("caps each goal at its allocation", () => {
		const many = Array.from({ length: 10 }, (_, i) => ({
			goal: "paid_tool" as const,
			query: `pricing query ${i}`,
			language: "en",
			rationale: "r",
		}));
		const { queries } = enforcePlanRules(
			input,
			many,
			allocateQueries(15),
			"en"
		);
		expect(queries.filter((q) => q.goal === "paid_tool")).toHaveLength(4);
	});
});

function modelPlanJson(language: string) {
	const allocation = allocateQueries(15);
	const queries = QUERY_GOALS.flatMap((goal) =>
		Array.from({ length: allocation[goal] }, (_, i) => ({
			goal,
			query: `${goal} search number ${i + 1}`,
			language: i % 2 === 0 ? language : "en",
			rationale: "test",
		}))
	);
	return JSON.stringify({ marketLanguage: language, queries });
}

describe("planQueries", () => {
	test("uses the model plan when it is valid", async () => {
		const budget = new Budget(DEFAULT_BUDGET);
		const plan = await planQueries({
			input,
			candidates: [scriptedCandidate([modelPlanJson("fr")], "planner")],
			budget,
			log: new MemoryRunLog(),
		});
		expect(plan.source).toBe("model");
		expect(plan.modelId).toBe("planner");
		expect(plan.marketLanguage).toBe("fr");
		expect(plan.queries).toHaveLength(15);
		expect(plan.warnings).toEqual([]);
		expect(budget.snapshot().aiCalls).toBe(1);
		expect(budget.snapshot().inputTokens).toBe(100);
	});

	test("repairs once when the first answer does not match the schema", async () => {
		const budget = new Budget(DEFAULT_BUDGET);
		const plan = await planQueries({
			input,
			candidates: [scriptedCandidate(['{"oops": true}', modelPlanJson("fr")])],
			budget,
			log: new MemoryRunLog(),
		});
		expect(plan.source).toBe("model");
		expect(budget.snapshot().aiCalls).toBe(2);
	});

	test("falls back to the next model when the first one errors", async () => {
		const log = new MemoryRunLog();
		const plan = await planQueries({
			input,
			candidates: [
				scriptedCandidate([new Error("rate limited")], "first"),
				scriptedCandidate([modelPlanJson("fr")], "second"),
			],
			budget: new Budget(DEFAULT_BUDGET),
			log,
		});
		expect(plan.modelId).toBe("second");
		expect(
			log.events.some((e) => e.level === "warn" && e.message.includes("first"))
		).toBe(true);
	});

	test("falls back to templates when no model is available", async () => {
		const plan = await planQueries({
			input,
			candidates: [],
			budget: new Budget(DEFAULT_BUDGET),
			log: new MemoryRunLog(),
		});
		expect(plan.source).toBe("template");
		expect(plan.marketLanguage).toBe("fr");
		expect(plan.queries).toHaveLength(15);
		expect(plan.warnings[0]).toContain("unavailable");
	});
});

describe("planCounterQueries", () => {
	const existing = [
		{
			id: "q01",
			goal: "against" as const,
			query: "kiné logiciel trop cher",
			language: "fr",
			rationale: "r",
		},
	];

	test("adds new against-searches, skips ones already run, numbers them c01..", async () => {
		const answer = JSON.stringify({
			queries: [
				{ query: "kiné logiciel trop cher", language: "fr", rationale: "dup" },
				{
					query: "kiné résilier abonnement agenda",
					language: "fr",
					rationale: "r",
				},
			],
		});
		const queries = await planCounterQueries({
			input,
			existing,
			candidates: [scriptedCandidate([answer])],
			budget: new Budget({ ...DEFAULT_BUDGET, counterSearches: 3 }),
			log: new MemoryRunLog(),
		});
		expect(queries).toHaveLength(3);
		expect(queries[0]).toMatchObject({
			id: "c01",
			query: "kiné résilier abonnement agenda",
			goal: "against",
			counter: true,
		});
		expect(queries.map((q) => q.id)).toEqual(["c01", "c02", "c03"]);
		expect(
			queries
				.slice(1)
				.every((q) => q.rationale === "Template search (fallback)")
		).toBe(true);
	});

	test("falls back to templates when no model answers", async () => {
		const queries = await planCounterQueries({
			input,
			existing,
			candidates: [],
			budget: new Budget(DEFAULT_BUDGET),
			log: new MemoryRunLog(),
		});
		expect(queries).toHaveLength(5);
		expect(queries.every((q) => q.goal === "against" && q.counter)).toBe(true);
	});
});
