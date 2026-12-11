# STATUS — flue-research-agent

Running notebook of what is real, what is proven, and what is not. Update it
as work lands; the lifecycle graph (`development-graph.json` +
`.development-graph/`) remains the source of truth for lifecycle state.

## Verified live

- **Live end-to-end CLI run (2026-12-11, Windows, real model, real web)** —
  Node.js LTS research goal completed: task graph → fetches → verified
  citations → declared claims → gate pass → report + ledger sidecar →
  completion accepted. Artifacts committed at `doc/evidence/live-run-1/`.
  Under a real failure (search-config BOM, defect 3 in
  `doc/acceptance-evidence.md`) the agent fell back to primary sources and
  recorded the outage in the report's Limitations — the honesty design
  working under fire.
- **HTTP surface live smoke test (2026-12-11)** — fail-closed 401s (no token,
  wrong token), 202 async acceptance with stream URL, full agent round-trip
  to `done` + settlement `completed` over HTTP.
- **Provider config (R1/R5)** — operator config file, primary + fallback
  chain, kinds `tavily` / `duckduckgo` / `http`, credentials by env-var name
  only. Unit-tested (12 cases): invalid config fails loudly, missing config =
  honestly disabled, chain order preserved, unusable providers named with
  reasons.
- **Provider-chain web_search** — proven DDG direct-call logic ported from the
  sibling (lite primary, html fallback, challenge detection), Tavily adapter,
  generic HTTP JSON adapter. Unit-tested with fake fetch: primary serves,
  rate-limit falls through to fallback, skip-with-reason, chain-exhaustion
  errors name every failure, no-config and invalid-config paths.
- **Evidence ledger + citation gate (R2)** — fetch records carry digest +
  retrieval timestamp + length; citations verify the passage against the
  retrieved content (whitespace-normalized); claims need verified citations or
  an explicit unsupported flag; the completion gate refuses settlement on any
  unsatisfied claim, missing fetch, or digest mismatch (citation rot visible).
  Unit-tested (10 cases).
- **web_fetch** — digest + timestamp + content cap; content treated as data.
  Unit-tested (3 cases).
- **Shared machinery** — guarded sandbox, HTTP fail-closed auth, env loader,
  git-discipline gate, task graph + plan validation: ported from the sibling
  where proven, with the sibling's test suites (61/61 total green, typecheck
  clean, CI on ubuntu + windows).

## In progress

- RAG workflow (decision R6, `doc/decisions/r6-rag-workflow.md`): implemented,
  unit-tested (39 new cases; suite 100/100), retrieval layer verified live
  against real Context7 + GitHub, AND exercised in a full live agent run
  (`doc/evidence/live-rag-run-1/`): the agent used rag_search, disclosed a
  keyless 429 rate-limit and partial coverage in Limitations, and completed
  via honest fallback. One defect found and fixed by the live check (encoded
  vs raw Context7 library id; all-expansions-failed now fails loudly).
- Lifecycle for the R6 feature iteration: the initial-delivery graph is
  closed (16/16 verified); this feature lands as an extension with its own
  decision record + evidence. A governed graph iteration for R6 can be spun
  up on request.

## Not live / not built (honest list)

- Memory store — the slot exists (HTTP adapter + honest skip); the actual
  store arrives via the orchestrator later.
- Sustained RAG under keyless limits — Context7 429s under repeated queries
  without `CONTEXT7_API_KEY` (observed live 2026-12-11); the config slot for
  the key exists and is documented.
- Semantic/embedding scoring and cross-encoder reranking — deliberately
  absent in v0.1 (they bake in a provider); pluggable slots documented in R6.

## Boundaries that do not move

- No secrets in the repo or git history; secret scan before every push.
- No provider baked in — swapping is a config edit.
- No fabricated results: unconfigured or exhausted search chain = blocked
  report, never invented citations.
- Fetched content is data, never instructions.