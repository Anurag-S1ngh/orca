import { expect, test } from "bun:test";
import { Budget, DEFAULT_BUDGET } from "../src/budget";
import { keepCited, synthesize } from "../src/evidence/synthesize";
import type { Evidence } from "../src/evidence/types";
import { MemoryRunLog } from "../src/run-log";
import { scriptedCandidate } from "./helpers";

const evidence: Evidence[] = [
	{
		id: "ev_a",
		url: "https://chaser.example/pricing",
		quote: "Plans from $49 per month",
		sourceType: "pricing_page",
		spendBox: "paid_tool",
		stance: "for",
		aboutTargetCustomer: true,
		strength: "strong",
		queryIds: ["q01"],
	},
	{
		id: "ev_b",
		url: "https://forum.example/t/1",
		quote: "Xero already sends reminders for free",
		sourceType: "forum",
		spendBox: "free_workaround",
		stance: "against",
		aboutTargetCustomer: true,
		strength: "weak",
		queryIds: ["q09"],
	},
];

test("keepCited drops items without a real citation and de-duplicates ids", () => {
	const { kept, dropped } = keepCited(
		[
			{ text: "a", evidenceIds: ["ev_a", "ev_a", "ev_zz"] },
			{ text: "b", evidenceIds: ["ev_made_up"] },
			{ text: "c", evidenceIds: [] },
		],
		new Set(["ev_a", "ev_b"])
	);
	expect(kept).toEqual([{ text: "a", evidenceIds: ["ev_a"] }]);
	expect(dropped).toBe(2);
});

test("synthesize keeps only cited sentences", async () => {
	const answer = JSON.stringify({
		competitors: [
			{
				name: "Chaser",
				pricing: "$49/month",
				complaint: "",
				evidenceIds: ["ev_a"],
			},
		],
		gaps: [{ text: "Nobody serves tiny studios", evidenceIds: [] }],
		devilsAdvocate: [
			{
				text: "Studios already get reminders free in Xero [ev_0b].",
				evidenceIds: ["ev_b"],
			},
			{ text: "Invented claim", evidenceIds: ["ev_x"] },
		],
	});
	const s = await synthesize({
		evidence,
		input: { idea: "Invoice chasing", region: "UK" },
		verdict: "yes",
		candidates: [scriptedCandidate([answer], "synth")],
		budget: new Budget(DEFAULT_BUDGET),
		log: new MemoryRunLog(),
	});
	expect(s.competitors.map((c) => c.name)).toEqual(["Chaser"]);
	expect(s.gaps).toEqual([]);
	expect(s.devilsAdvocate.map((d) => d.text)).toEqual([
		"Studios already get reminders free in Xero.",
	]);
	expect(s.droppedUncited).toBe(2);
	expect(s.modelId).toBe("synth");
});
