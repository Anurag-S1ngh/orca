/**
 * Phase 1 from the command line: idea -> search plan -> searches -> page texts.
 *
 *   bun run phase1 -- --idea "Scheduling tool for physiotherapy clinics" --region France [--customer "Small clinics"]
 *
 * Reads API keys from apps/server/.env (GROQ_API_KEY, GEMINI_API_KEY, TAVILY_API_KEY, ...).
 * Writes the full result to packages/engine/.runs/ (git-ignored).
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import type { EngineEnv } from "../src/index";
import {
	buildCandidates,
	MemoryCache,
	MemoryRunLog,
	modelConfigFromEnv,
	researchInputSchema,
	runPhase1,
	searchProvidersFromEnv,
} from "../src/index";

const { values } = parseArgs({
	options: {
		idea: { type: "string" },
		region: { type: "string", default: "France" },
		customer: { type: "string" },
	},
});

const input = researchInputSchema.parse({
	idea: values.idea ?? "Scheduling tool for physiotherapy clinics",
	region: values.region,
	targetCustomer: values.customer,
});

const env = process.env as EngineEnv;
const candidates = buildCandidates(modelConfigFromEnv(env));
const providers = searchProvidersFromEnv(env);

console.log(`\nIdea:     ${input.idea}\nRegion:   ${input.region}`);
console.log(
	`Models:   ${candidates.map((c) => `${c.provider}/${c.modelId}`).join(" -> ") || "(none, template plan)"}`
);
console.log(
	`Search:   ${providers.map((p) => p.name).join(" -> ") || "(none)"}\n`
);

const log = new MemoryRunLog();
const started = Date.now();
const result = await runPhase1({
	input,
	candidates,
	providers,
	cache: new MemoryCache(),
	log,
});
const seconds = ((Date.now() - started) / 1000).toFixed(1);

console.log(
	`Plan (${result.plan.source}${result.plan.modelId ? `, ${result.plan.modelId}` : ""}), market language: ${result.plan.marketLanguage}`
);
for (const q of result.plan.queries) {
	const outcome = result.outcomes.find((o) => o.queryId === q.id);
	const status = outcome?.error
		? "ERR"
		: String(outcome?.resultCount ?? 0).padStart(3);
	console.log(
		`  ${q.id} [${q.goal.padEnd(11)}] (${q.language}) ${status}  ${q.query}`
	);
}
for (const w of result.plan.warnings) {
	console.log(`  ! ${w}`);
}

console.log(`\nUnique results: ${result.uniqueResults}`);
console.log(
	`Pages read:     ${result.pages.length} (${result.pages.filter((p) => p.source === "search_provider").length} from provider text, ${result.pages.filter((p) => p.source === "fetched").length} fetched)`
);
console.log(`Failed pages:   ${result.failures.length}`);
for (const f of result.failures.slice(0, 10)) {
	console.log(`  - ${f.url}: ${f.reason}`);
}
if (Object.keys(result.disabledProviders).length > 0) {
	console.log(
		`Disabled providers: ${JSON.stringify(result.disabledProviders)}`
	);
}

const u = result.usage;
console.log(
	`\nBudget: ${u.searches} searches (${u.providerCalls} provider calls, ${u.cacheHits} cache hits) · ${u.pages} pages · ${u.aiCalls} AI calls · ${u.inputTokens + u.outputTokens} tokens · ${seconds}s`
);

const dir = join(import.meta.dir, "..", ".runs");
await mkdir(dir, { recursive: true });
const file = join(
	dir,
	`phase1-${new Date().toISOString().replace(/[:.]/gu, "-")}.json`
);
await writeFile(
	file,
	JSON.stringify({ input, ...result, events: log.events }, null, 2)
);
console.log(`Full result: ${file}\n`);
