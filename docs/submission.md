# Submission sections

Sections required by the AI Agents for Founders Challenge (HETIC 2026). Numbers marked _measured_ come from logged runs (`run_events` table and the run's budget usage). Numbers marked _to measure_ must be filled in by the team before submitting.

## AI Disclosure Statement

### Runtime (what judges' runs use): free tiers and open-weight models only

| Model / tool                                    | Provider                 | Role in the agent                         | Plan                            | Calls / usage per run                                 |
| ----------------------------------------------- | ------------------------ | ----------------------------------------- | ------------------------------- | ----------------------------------------------------- |
| Gemma 4 31B (`gemma-4-31b-it`, open-weight)     | Google AI Studio         | Plans searches; extracts candidate quotes | Free tier                       | 1 planning call + ~10 extraction calls (4 pages each) |
| Gemma 4 26B (`gemma-4-26b-a4b-it`, open-weight) | Google AI Studio         | Fallback when 31B is overloaded           | Free tier                       | Only on failure                                       |
| Gemma 4 31B (`google/gemma-4-31b-it:free`)      | OpenRouter               | Second fallback                           | Free (`:free` model)            | Only on failure                                       |
| Fixed search templates                          | Code                     | Fallback when no model answers            | —                               | Only on failure                                       |
| Tavily Search                                   | Tavily                   | Web search with page text                 | Free plan (1,000 credits/month) | 15 credits (≤20 with counter-search)                  |
| SearXNG / DuckDuckGo HTML                       | Self-hosted / DuckDuckGo | Search fallbacks                          | Free, keyless                   | Only on failure                                       |
| Turso                                           | Turso                    | Database and cache                        | Free plan                       | —                                                     |
| Cloudflare Workers                              | Cloudflare               | API hosting                               | Free plan                       | —                                                     |

**Tokens per run (measured):** a 40-page run with the extraction design used 11 AI calls, about 47,000 input and 12,000 output tokens (run `03a535fa`, dev model). Gemma calls measured 4,000–5,100 input and 300–760 output tokens per extraction call, so a Gemma run is about 50,000 input and 5,000–8,000 output tokens. Each run is capped at 40 AI calls, 15 searches and 40 pages. The UI shows the live counts and "€0.00".

**Quotes checked by code:** in the measured run the model proposed 114 quotes; 10 (8.8%) were rejected because they were not on the page.

### Development only (never used by the deployed agent)

| Tool                                                    | Role                                                                                         | Plan                                                                                                                               |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| DeepSeek V4.1 Flash via OpenCode Go                     | Faster model for local development and testing (`OPENCODE_GO_API_KEY`)                       | Paid subscription. The key is not bound to the deployed Worker (`packages/infra/alchemy.run.ts`), so it cannot be used at runtime. |
| Claude (Anthropic), used through OpenCode / Claude Code | AI-assisted building: code, tests and documentation were written with an AI coding assistant | _Team to fill in the plan used_                                                                                                    |

## Time-Saved Report

**Task:** for a product idea and a region, find out whether the target customers already pay to solve the problem: competitors and prices, paid staff or services, free workarounds, evidence against, and a sourced summary to base a decision on.

|                                   | Before (manual) | After (Orca)                                                                                                                                  |
| --------------------------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Searching and reading             | _To measure_    | 15 searches and 40 pages, automatic                                                                                                           |
| Collecting quotes with sources    | _To measure_    | Automatic; every quote checked against its page                                                                                               |
| Agent time per run                | —               | **~2 minutes** measured with a fast model (108–125 s over 6 runs, [evaluation](evaluation.md)); about 6 minutes on free Gemma when it is busy |
| Founder review (votes + decision) | —               | _To measure_                                                                                                                                  |
| **Total**                         | _To measure_    | _To measure_                                                                                                                                  |

**How to measure (before submitting):** give 2–3 classmates the same idea and region (for example "Invoice chasing tool for design studios", United Kingdom). Ask them to answer the same question by hand with a search engine, collecting at least 10 sourced quotes for and against, and time them. Then time the same people using Orca, including review and decision. Report both times, and the number of sourced quotes each produced.

## Human Judgment

| The agent does                                                                                        | The founder decides                                                                         | Why                                                                                                                                                       |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Plans searches, including ≥30% looking for evidence _against_                                         | —                                                                                           | Counter-evidence is built in so the founder is not shown only what they hope to see.                                                                      |
| Extracts candidate quotes                                                                             | Whether each quote is relevant to _their_ customer (votes change the headline)              | The model cannot know which segment the founder really targets.                                                                                           |
| Checks every quote against its page in code; scores strength by fixed rules                           | —                                                                                           | Lets the founder trust the _source_ without trusting the model.                                                                                           |
| Computes a headline from the evidence                                                                 | Go / change the target / stop                                                               | A headline is a summary, not a decision.                                                                                                                  |
| Writes the strongest case _against_ the headline (devil's advocate), citing only checked quotes       | Whether the case changes their mind; can run 5 more counter-searches                        | Forces the founder to face the best counter-argument before deciding.                                                                                     |
| Lists customer groups found in the evidence with their own for/against counts; pre-fills a price      | Which group to target; the market-size numbers                                              | Market size is a judgment call; Orca never invents it.                                                                                                    |
| —                                                                                                     | Their guess _before_ seeing evidence; their reason; what would change their mind (required) | Committing first, then comparing, shows the founder their own bias. Writing what would change their mind turns the decision into something they can test. |
| Warns when counter-evidence is thin, when one site dominates, when the planner fell back to templates | Whether to search harder or ignore the warning                                              | Warnings are shown, never silently applied.                                                                                                               |

The agent never writes the decision and the report cannot include one the founder did not write.

## Responsible AI

**Data used.** Only public web pages returned by search, plus what the founder types. No personal data is collected; there are no accounts. Runs are stored in the team's Turso database so they can be resumed and replayed.

**Privacy.** Search queries and page text are sent to Tavily and to the model providers listed above. Founders should not type confidential details into the idea field.

**Known limitations and bias.**

- Web evidence over-represents English-language, online, well-indexed businesses. Offline or local markets can look like "nobody pays" when the truth is "nobody writes about it". Orca warns when few searches are in the local language.
- Vendor pages and SEO comparison articles are over-represented in search results, and they argue _for_ paying. The "little evidence against" warning and the required counter-searches reduce this but do not remove it.
- The model labels each quote (spend box, for/against, source type). These labels can be wrong; that is why every quote can be voted down and why strength comes from fixed rules.
- Prices are taken from quotes as written; currency and period may be unclear.
- The quote check proves a sentence is on the page, not that the page is true or current. Pages older than 3 years are downgraded one strength level when a date is known.

**Failure cases and how they show up.**

- Free models busy or rate-limited: three model routes, then fixed templates (shown as a warning). Pages that still fail are listed with a retry button.
- Search provider down or out of credits: fallback providers; failed searches don't count against the budget.
- Pages behind logins, cookie walls or JavaScript: recorded with the reason and skipped.
- Too little evidence: the headline says "Not enough evidence" instead of guessing.
