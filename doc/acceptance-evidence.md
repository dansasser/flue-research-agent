# Acceptance evidence — flue-research-agent

Real runs, real results. Each entry states what was run, what happened, and
what was fixed. Nothing here is simulated.

## Static validation (every increment)

- `npm run check:types` — clean (tsc --noEmit, TypeScript 7).
- `npm run test:validation` — 61/61 green as of commit `76a59a8`
  (provider-config 12, evidence-ledger 10, web-search 7, web-fetch 3,
  git-gate/guard/http-auth/load-env ported suites 29).
- CI: `.github/workflows/ci.yml` runs both on ubuntu-latest and windows-latest
  (platform-neutral rule enforced by the pipeline, not just claimed).
- Secret scan before every push (patterns: OpenAI-style keys, AWS keys, PEM
  headers, inline `TAVILY_API_KEY=`/`CODE_AGENT_HTTP_TOKEN=` values). All
  pushes so far: SCAN CLEAN.

## Bring-up run 2026-12-11 (Windows, live) — exposed two real defects

Goal: current Node.js LTS version + codename from official public sources.
Launcher: file-based (PowerShell 5.1 mangles inline JSON `--data` args — the
same trap the sibling repo documented).

1. **Defect: workspace validated too early.** `loadConfig()` threw at module
   load because the *default* workspace did not exist, before the briefing's
   `workspace` override could resolve. Fixed: the agent validates the final
   resolved workspace (briefing wins), commit `64c5e5f`.
2. **Defect: `.env` BOM breaks the flue CLI's env parser.** A `.env` written
   with PowerShell 5.1 `Set-Content -Encoding utf8` carries a UTF-8 BOM;
   Node's `util.parseEnv` (used by the flue CLI) then sees the first key as
   `\ufeffGOROMBO_CONNECT_API_KEY` and the run fails with
   "API key auth failed ... not set" even though the file looks correct.
   Fixed: `.env` rewritten with node (LF, no BOM), verified through the same
   parser the CLI uses (`parseEnv` returns the correct keys).

Both defects are environment/plumbing findings, not design changes; they are
recorded here and in `doc/STATUS.md` because a public repo's value is partly
its honest failure history.

## Live end-to-end run 2026-12-11 (Windows, real model, real web) — PASSED

- **Goal as briefed:** determine the current Node.js LTS version and its
  codename from official public sources; produce a cited report with the fixed
  sections, then complete with evidence.
- **What happened:** the agent planned a task graph, attempted the configured
  search chain, found `search-config.json` invalid (BOM — see defect 3), and
  honestly fell back to direct fetches of the authoritative primary sources
  (nodejs.org releases table + download page). It fetched both pages, cited
  verbatim passages (verified against retrieved content by the ledger),
  declared material claims, passed the evidence gate, wrote
  `report.md` + `evidence-ledger.json`, and `mark_task_complete` accepted its
  evidence. Final answer: Node.js 26, v26.15.0, codename "Lithium" (Active
  LTS), corroborated across two official pages.
- **Artifacts:** committed under `doc/evidence/live-run-1/` (the report and
  the ledger sidecar, verbatim from the workspace).
- **Honesty under failure:** the search-provider outage is recorded in the
  report's Limitations section — the agent reported the caveat instead of
  papering over it or inventing search results. This is the designed behavior
  working under real failure.

3. **Defect: `search-config.json` BOM (same root cause as defect 2).** The
   setup script wrote it with PowerShell 5.1 `Set-Content -Encoding utf8`;
   the flue-side JSON read then failed with "invalid JSON". The agent handled
   it honestly (defect path above). Fixed: config rewritten with node, BOM
   verified absent. Lesson recorded in AGENTS.md-adjacent docs: never write
   repo config files from PS 5.1 with `-Encoding utf8`.

## RAG retrieval-layer live verification 2026-12-11 — PASSED

Direct `runRagQuery` against live Context7 + GitHub (no model), query
`hono routing middleware`, config from `rag-config.example.json` with the
memory slot disabled:

- **context7: 3 candidates** from live docs; **github: 5 candidates** from
  live search; **memory: skipped honestly** (`source disabled in config`).
- Selection ranked the curated Context7 docs above every GitHub repo
  (composite 0.867 for the official Hono Middleware — authority 0.862 from
  its trustScore, recency 0.958) over repo search hits (0.348–0.574). The
  scoring model demonstrably does work a sequential lookup cannot.
- Stale results sink on recency (a two-year-old repo scored recency 0.002
  and ranked last).

### Defect found and fixed by this live check (fourth bring-up defect)

The first live run returned **0 context7 candidates with no error**: the
library id was percent-encoded (`%2Fhonojs%2Fhono`) but the API resolves the
id with its leading slash verbatim (`/api/v1//honojs/hono`); encoded 404s,
raw 200s — probed both shapes live. Worse, the per-library skip made an
all-fail expansion look like an honest empty source. Fixed: raw id, and if
the search succeeds but EVERY library expansion fails, the source now fails
loudly with the per-library reasons (new test covers it). Suite 100/100.

## RAG live agent run 2026-12-11 — PASSED

Full live agent execution where the goal forces RAG use ("how does middleware
work in Hono — use rag_search for library documentation"). The agent:

- Called `rag_search` twice. First query: one Context7 lead (a casbin README)
  — correctly judged off-topic for core mechanics and NOT cited. Second
  query: Context7 HTTP 429 (keyless rate limit), 0 GitHub candidates, memory
  slot disabled — **all disclosed verbatim in the report's Limitations**.
- Fell back to `web_search`, found the official hono.dev docs, fetched and
  verified both pages with exact-passage citations, declared 9 material
  claims, passed the evidence gate, wrote `report.md` + ledger sidecar, and
  `mark_task_complete` accepted its evidence.
- Artifacts committed at `doc/evidence/live-rag-run-1/`.

This is the honesty design working under real failure for the third time:
partial RAG coverage → disclosed, not papered over; the agent adapted its
research path without inventing anything. Operational note: keyless Context7
rate-limits under repeated queries — operators should set `CONTEXT7_API_KEY`
for sustained RAG use (the config slot already exists).

## Search-chain live run 2026-12-11 — PASSED (last "should have been live" gap closed)

Live agent run whose goal forces the web-search chain (Hono latest stable
release): the agent searched via the chain — Tavily primary honestly skipped
(no `TAVILY_API_KEY` set), **DuckDuckGo fallback served** — then fetched and
verified the official sources (github.com/honojs/hono releases page: v5.0.1
tagged "Latest", Dec 10 2026; hono.dev corroborating v5 as current major).
Three verified citations, evidence gate passed, completion accepted. Honest
Limitations recorded: npmjs.com returned HTTP 403 to the fetcher, so the
registry listing was not directly verified — the report says so rather than
papering over it. The agent even reasoned about source choice (fast-moving
version number → web over RAG). Artifacts: `doc/evidence/live-chain-run-1/`.

This was the final item on the "should have been live" list; what remains
not-live is genuinely future (memory store, semantic scoring, orchestrator
integration via sim-one-alpha).

## Governed R6 graph iteration 2026-12-11 — CLOSED

Owner direction ("The word") approved spinning up a governed graph iteration
for the R6 feature. Executed:

- **Mutation 1** (`mutation-add-r6.json`): added `resolve-r6-rag-workflow`,
  `implement-rag-workflow`, `verify-rag-delivery` with full artifact lineage
  off the entry node. Previewed (the validator caught missing artifact-lineage
  edges — fixed), applied actor-bound with exact-base digests; graph v4→v5,
  all verified work preserved.
- **specctl verify** then required the verification node to consume every
  resolved decision (the R1–R5 rule). **Mutation 2**
  (`mutation-r6-consume.json`): `verify-specification-set` now consumes
  `decision:r6-rag-workflow`; graph v5→v6. This legitimately invalidated the
  original chain (the spec-verification contract changed), so the governed
  v1 recovery ran: resume → re-verify → re-approve (dan-sasser, delegation +
  R6 direction) → re-complete with generation-2 evidence.
- **R6 chain executed live through the runtime**: resolve-r6 (decision
  record), implement-rag-workflow (code + 39 tests), verify-rag-delivery
  (live evidence above) — each claimed, completed with durable evidence.
- Final: **19/19 nodes verified, run completed (version 56), specctl verify
  PASS** (6 decisions, 0 errors, 0 warnings).

Tooling lesson recorded in `doc/STATUS.md`: a completed v1 run cannot
schedule added nodes until a successful mutation triggers the readiness
refresh; the invalidate→resume→re-complete flow is the v1 path.

## HTTP surface live smoke test 2026-12-11 — PASSED

- `npm run dev` (vite + flue plugin) on :5173.
- POST without token → **401** (fail closed). POST with wrong bearer →
  **401**. POST with correct bearer → **202 Accepted** with
  `{streamUrl, submissionId, uid}` (async contract).
- Stream GET with correct bearer → event stream; the smoke agent ran to
  completion: state `done`, settlement `completed`, `mark_task_complete`
  accepted (trivial goal: plan → report → gate → complete).
- The stream route is covered by the same fail-closed middleware (a GET with
  a mis-extracted token also 401s — verified during bring-up).