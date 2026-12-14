# Orca: market research with receipts

**Before you build, find out if people already pay for it.** You type a product idea and a region. Orca searches the web for evidence that these customers already spend money on the problem, and for evidence that they don't. Every claim links to the page it came from, every quote is checked against that page by code, and **you** make the call.

Built for the _AI Agents for Founders Challenge, HETIC 2026_.

**Demo video (1:40):** https://youtu.be/GlniVmbiZq0  
**Try a finished run without signing in:** https://orca.anuragsingh2313.workers.dev/run?id=2b0562b3-2497-4202-bfd2-6a9cc4d00577  
**Architecture:** [docs/architecture.md](docs/architecture.md)

**Live:** https://orca.anuragsingh2313.workers.dev (free models only; a free account is needed to start a run). Deploy your own with `bun run deploy` after `cd packages/infra && bunx alchemy profile edit --add Cloudflare`.

- **The AI extracts.** A free, open-weight model plans the searches and pulls candidate quotes out of pages.
- **Code checks.** A quote is kept only if it really appears on the page. Strength (strong/medium/weak) and the headline are computed by fixed rules, not by the model.
- **The human decides.** The founder reviews every piece of evidence and writes the decision and "what would change my mind". The agent never decides.

## How a run works

1. **Start.** Idea, region and an optional target customer. Starting a run needs a free account (WorkOS AuthKit); runs are listed under _My research_. Run pages stay readable by link without signing in.
2. **Plan.** The model writes 15 searches across five goals: paid tools, paid people, free workarounds, evidence _against_, and market size. Code enforces at least 30% counter-evidence searches and flags missing local-language searches. If no model answers, fixed templates are used and the founder is told.
3. **Search and read.** Tavily (free plan) returns results with page text; SearXNG and DuckDuckGo are fallbacks. Pages are picked round-robin across searches so every goal gets coverage.
4. **Extract and verify.** The model proposes quotes in batches of 4 pages. Code keeps a quote only if ≥95% of its words appear in one window of the page _and_ every number matches exactly; the founder sees the page's own wording.
5. **Review.** Headline ("Mostly yes / Partly / Mostly no / Not enough evidence"), the Spend Map (paid tool, paid person, free workaround, nothing), monthly price range, and warnings such as thin counter-evidence. Each quote can be marked relevant or not; the headline updates live.
6. **Summary and second look.** The AI writes who already sells to them (with prices), the gaps, and a devil's-advocate case against the headline, from checked quotes only; code removes any sentence without a valid source. _Search harder against this idea_ runs 5 more counter-searches.
7. **Decide.** Pick the customer group to focus on (groups found in the evidence, with their own for/against counts) and, optionally, do market maths with your own numbers. Then go / change the target / stop, why, and what would change your mind (both required). The decision is shown next to the evidence, and the report can be downloaded as Markdown.

See [docs/architecture.md](docs/architecture.md), [docs/evaluation.md](docs/evaluation.md) (4/6 exact on ideas with an expected answer) and [docs/submission.md](docs/submission.md) (AI disclosure, time saved, human judgment, responsible AI).

## Optional sign-in (WorkOS AuthKit)

Sign-in is off until the three `WORKOS_*` settings are filled in; Orca then shows a _Log in_ button (new users get an account the first time) and a _My research_ page, and **starting a run requires being signed in** (enforced by the API). Without the keys, anyone can start runs, as before. In the WorkOS dashboard add, for each origin you use (`http://localhost:3002` locally, the Worker URL in production):

- Redirect URI: `<origin>/auth/callback`
- Initiate login URI: `<origin>/auth/login`
- Sign-out URI: the app's home page (`http://localhost:3001/` locally, `<worker-url>/` in production)

The session is a sealed (encrypted) httpOnly cookie; the browser never sees tokens. Run pages stay readable by anyone with the link, signed in or not.

## Run it locally

Requirements: [Bun](https://bun.sh) 1.4+.

```bash
bun install
cp apps/server/.env.schema apps/server/.env    # then fill in the keys below
echo NEXT_PUBLIC_SERVER_URL=http://localhost:3002 > apps/web/.env
bun run db:push                                 # create the tables in your Turso database
bun run dev:server                              # API on http://localhost:3002
bun run dev:web                                 # app on http://localhost:3001
```

### Keys (all free)

| Variable (`apps/server/.env`)         | What for                                                                     | Where                                                  |
| ------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------ |
| `DATABASE_URL`, `DATABASE_AUTH_TOKEN` | Runs, cache, evidence                                                        | [Turso](https://turso.tech) free plan                  |
| `TAVILY_API_KEY`                      | Web search (1,000 credits/month free; a run uses ~15)                        | [Tavily](https://app.tavily.com)                       |
| `GOOGLE_API_KEY`                      | Gemma 4 31B and 26B (free tier)                                              | [Google AI Studio](https://aistudio.google.com/apikey) |
| `OPENROUTER_API_KEY`                  | Gemma 4 31B `:free` fallback                                                 | [OpenRouter](https://openrouter.ai/keys)               |
| `CORS_ORIGIN`                         | The web app's URL                                                            | `http://localhost:3001`                                |
| `OPENCODE_GO_API_KEY`                 | _Optional, local development only._ Paid; never bound to the deployed Worker | [OpenCode](https://opencode.ai/console)                |
| `WORKOS_API_KEY`, `WORKOS_CLIENT_ID`  | _Optional._ Sign-in with WorkOS AuthKit; leave empty to run without accounts | [WorkOS](https://dashboard.workos.com/)                |
| `WORKOS_COOKIE_PASSWORD`              | _Optional._ Encrypts the session cookie (≥32 characters)                     | `openssl rand -base64 32`                              |

Without any model key, Orca still runs: searches fall back to fixed templates and the UI says so. Without a Tavily key, the keyless DuckDuckGo fallback is used (it gets rate-limited quickly).

### Command line

```bash
bun run phase1 -- --idea "Scheduling tool for physiotherapy clinics" --region France
```

Runs plan → search → read and writes the result to `packages/engine/.runs/`.

## Project structure

```
apps/web         Next.js UI (landing + start page, run page, My research)
apps/server      Hono on Cloudflare Workers (API + /auth sign-in routes); dev/ has a Bun dev server
packages/engine  Research engine: planner, search router, page reader,
                 evidence extraction, quote verifier, strength rules, headline
packages/api     oRPC endpoints: start, search, read, extract, counterSearch, synthesize, vote, decide, get, mine, auth.session
packages/db      Drizzle schema (Turso / SQLite)
packages/infra   Cloudflare deployment (Alchemy)
```

## Quality

```bash
bun run test          # engine unit tests (no keys needed: fake providers and mock models)
bun run check-types
bunx ultracite check
```

## Limits

- Free models are often busy. A run takes about 2 minutes when they answer quickly, and much longer when they don't. Pages that fail are listed with a "try again" button.
- Web evidence over-represents English-language, well-indexed, online businesses. Offline markets and niche industries can look like "no one pays" when the truth is "no one writes about it".
- The headline is a rule-based summary of what was found, not a market forecast. "Not enough evidence" is a valid answer.
