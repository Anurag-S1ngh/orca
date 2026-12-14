# Architecture

Principle: **the AI extracts, code checks, the human decides.**

![Orca architecture](architecture.png)

_Overview image (source: `architecture-diagram.html`). The detailed data flow follows._

```mermaid
flowchart TD
    subgraph Browser["Browser (Next.js, apps/web)"]
        S1["Start: idea, region, customer<br/>(optional sign-in: WorkOS AuthKit)"]
        S2["Progress: searches, pages,<br/>quotes kept / rejected, budget"]
        S3["Review: headline, Spend Map,<br/>🧠 vote on each quote"]
        S4["🧠 Decide: go / change target / stop<br/>+ what would change my mind"]
        S5["Decision next to the evidence<br/>+ Markdown report"]
        S1 --> S2 --> S3 --> S4 --> S5
    end

    subgraph Server["API (Hono + oRPC on Cloudflare Workers, packages/api)"]
        A1[start] --> A2[search] --> A3[read] --> A4[extract]
        A8[counterSearch]
        A9[synthesize]
        A5[vote]
        A6[decide]
        A7[get]
    end

    subgraph Engine["Research engine (packages/engine)"]
        P["Planner<br/>15 searches, ≥30% against,<br/>local language, template fallback"]
        R["Search router<br/>Tavily → SearXNG → DuckDuckGo<br/>cache + circuit breaker"]
        PR["Page reader<br/>provider text or fetch + HTML clean-up"]
        X["Extractor<br/>4 pages per call, 3 calls in parallel"]
        V["Quote verifier (code)<br/>≥95% word match, numbers exact"]
        ST["Strength rules (code)"]
        H["Headline + Spend Map (code)<br/>strong 3 / medium 2 / weak 1"]
        SY["Synthesis<br/>competitors, gaps, devil's advocate<br/>uncited sentences removed (code)"]
        M["Model router<br/>Gemma 4 31B → Gemma 4 26B (Google)<br/>→ Gemma 4 31B :free (OpenRouter)"]
    end

    DB[("Turso (SQLite)<br/>runs, results, pages,<br/>evidence, votes, event log, cache")]

    S1 -- "one short call per step" --> A1
    S2 -.-> A2 & A3 & A4
    S3 -.-> A5
    S4 -.-> A6
    S2 & S3 -.-> A7

    A1 --> P --> M
    A2 --> R
    A3 --> PR
    A4 --> X --> M
    X --> V --> ST
    A5 & A7 --> H
    A8 --> P
    A9 --> SY --> M
    Server <--> DB
```

## Why it is built this way

| Decision                                                  | Reason                                                                                                                                                                  |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| One short API call per step, driven by the browser        | Workers requests stay short; a reload resumes from the saved status; each step can be retried on its own.                                                               |
| Quote check, strength and headline in plain code          | Repeatable and explainable: the same evidence always gives the same answer, and the founder can see why. Invented quotes are caught (10 of 114 in one measured run).    |
| Founder votes recompute the headline                      | The founder's judgment changes the result directly, instead of being a comment on it.                                                                                   |
| Fixed budget per run (15 searches, 40 pages, 40 AI calls) | Stays inside free tiers; shown live in the UI. Failed searches are refunded.                                                                                            |
| Fallback at every layer                                   | Models: 3 routes, then fixed templates. Search: 3 providers. Pages: provider text, then own fetch. DB: one retry on dropped connections. Browser: two retries per step. |
| Results cached in Turso                                   | Repeated searches and pages cost nothing and make demo replays fast.                                                                                                    |

## Data

| Table           | Holds                                                                                                        |
| --------------- | ------------------------------------------------------------------------------------------------------------ |
| `runs`          | Input, owner (WorkOS user ID, if signed in), search plan, budget usage, progress (decision, extracted pages) |
| `run_results`   | Every search result (URL, title, snippet, page text from the provider)                                       |
| `run_pages`     | Pages read, with text or the reason they failed                                                              |
| `run_evidence`  | Checked quotes with box, stance, strength, price, founder vote                                               |
| `run_events`    | Step-by-step log: model used, tokens, failures, rejected quotes                                              |
| `cache_entries` | Search and page cache with expiry                                                                            |
