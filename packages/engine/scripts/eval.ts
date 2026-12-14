/**
 * Accuracy check: runs a set of ideas whose answer we expect through the real
 * API (start -> search -> read -> extract) and compares the headline.
 *
 *   bun run scripts/eval.ts [apiBaseUrl]     (default http://localhost:3002)
 *
 * The expected verdicts are the team's judgement, not ground truth. Each run
 * uses ~15 Tavily credits. Results go to packages/engine/.runs/ (git-ignored).
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

type Verdict = "yes" | "partly" | "no" | "not_enough_evidence";

const CASES: {
	idea: string;
	region: string;
	targetCustomer: string;
	expected: Verdict;
	why: string;
}[] = [
	{
		idea: "Scheduling tool for physiotherapy clinics",
		region: "France",
		targetCustomer: "Small clinics",
		expected: "yes",
		why: "Established paid booking software for physios with public prices",
	},
	{
		idea: "Payroll software for small restaurants",
		region: "United Kingdom",
		targetCustomer: "Independent restaurants",
		expected: "yes",
		why: "Payroll is a legal obligation; restaurants pay software or accountants",
	},
	{
		idea: "Accounting software for freelancers",
		region: "France",
		targetCustomer: "Auto-entrepreneurs",
		expected: "yes",
		why: "Many paid tools target French freelancers",
	},
	{
		idea: "Invoice chasing tool for design studios",
		region: "United Kingdom",
		targetCustomer: "Design studios with 2-10 people",
		expected: "partly",
		why: "Paid tools exist, but accounting software already sends reminders for free",
	},
	{
		idea: "Meal planning app for university students",
		region: "France",
		targetCustomer: "University students",
		expected: "no",
		why: "Students improvise or use free apps; few pay",
	},
	{
		idea: "Habit tracker app for teenagers",
		region: "United States",
		targetCustomer: "Teenagers",
		expected: "no",
		why: "Teenagers rarely pay for apps; many free habit trackers",
	},
];

const ORDER: Verdict[] = ["no", "partly", "yes"];
const base = (process.argv[2] ?? "http://localhost:3002").replace(/\/+$/u, "");

async function call<T>(step: string, body: unknown): Promise<T> {
	const response = await fetch(`${base}/rpc/research/${step}`, {
		method: "POST",
		headers: {
			"content-type": "application/json",
			"user-agent": "orca-eval/0.1",
		},
		body: JSON.stringify({ json: body }),
	});
	if (!response.ok) {
		throw new Error(
			`${step}: HTTP ${response.status} ${(await response.text()).slice(0, 200)}`
		);
	}
	return ((await response.json()) as { json: T }).json;
}

async function drain(
	step: string,
	body: Record<string, unknown>
): Promise<void> {
	let remaining = 1;
	while (remaining > 0) {
		// biome-ignore lint/performance/noAwaitInLoops: each call continues where the previous one stopped
		({ remaining } = await call<{ remaining: number }>(step, body));
	}
}

function grade(expected: Verdict, actual: Verdict): "match" | "near" | "miss" {
	if (expected === actual) {
		return "match";
	}
	const gap = Math.abs(ORDER.indexOf(expected) - ORDER.indexOf(actual));
	return actual !== "not_enough_evidence" && gap === 1 ? "near" : "miss";
}

const rows: Record<string, unknown>[] = [];
for (const c of CASES) {
	const started = Date.now();
	try {
		// biome-ignore lint/performance/noAwaitInLoops: runs one at a time to stay inside free-tier rate limits
		const { runId, plan } = await call<{
			runId: string;
			plan: { source: string };
		}>("start", {
			idea: c.idea,
			region: c.region,
			targetCustomer: c.targetCustomer,
			guess: { pays: "partly" },
		});
		await drain("search", { runId });
		await drain("read", { runId, max: 8 });
		await drain("extract", { runId });
		const run = await call<{
			headline: { verdict: Verdict; score: number; counted: number };
			progress: { rejectedQuotes: number; failedExtractUrls: string[] };
			usage: { aiCalls: number; inputTokens: number; outputTokens: number };
		}>("get", { runId });
		const row = {
			idea: c.idea,
			expected: c.expected,
			actual: run.headline.verdict,
			grade: grade(c.expected, run.headline.verdict),
			score: Number(run.headline.score.toFixed(2)),
			quotes: run.headline.counted,
			rejected: run.progress.rejectedQuotes,
			failedPages: run.progress.failedExtractUrls.length,
			planner: plan.source,
			aiCalls: run.usage.aiCalls,
			tokens: run.usage.inputTokens + run.usage.outputTokens,
			seconds: Math.round((Date.now() - started) / 1000),
			runId,
		};
		rows.push(row);
		console.log(JSON.stringify(row));
	} catch (error) {
		const row = { idea: c.idea, expected: c.expected, error: String(error) };
		rows.push(row);
		console.log(JSON.stringify(row));
	}
}

const graded = rows.filter((r) => "grade" in r);
const matches = graded.filter((r) => r.grade === "match").length;
const near = graded.filter((r) => r.grade === "near").length;
console.log(
	`\n${matches}/${CASES.length} exact, ${near} one step off, ${CASES.length - graded.length} errors`
);

const dir = join(import.meta.dir, "..", ".runs");
await mkdir(dir, { recursive: true });
await writeFile(
	join(dir, `eval-${new Date().toISOString().replace(/[:.]/gu, "-")}.json`),
	JSON.stringify({ base, rows }, null, 2)
);
