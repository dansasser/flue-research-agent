# Delivery record — flue-research-agent

Final handoff record for the first delivery of the research agent.

## What was delivered

A goal-completion **research agent** on Flue: give it a research goal and it
plans a task graph, searches via an operator-configured provider chain,
fetches candidate sources, cites only passages that provably appear in
retrieved content, declares material claims (verified or explicitly
unsupported), and settles with a fixed-section markdown report + JSON
evidence-ledger sidecar — or reports blocked honestly. Bounded by iteration
caps, per-node attempt caps, and a no-progress detector.

## Decisions honored (durable records in `doc/decisions/`)

- **R1** search provider selection = operator config file, primary + fallback
  chain, kinds + endpoint + credential-env-name; no provider baked in.
- **R2** evidence = fetch-and-verify per material claim; ledger records URL +
  retrieval timestamp + content digest + supporting passage; unsupported
  claims explicitly flagged.
- **R3** deliverable = fixed-section markdown report (question, findings,
  citations, limitations) + JSON ledger sidecar.
- **R4** scope = web-only v0.1; local corpora later behind the same interface.
- **R5** recommended default primary = Tavily, keyless DuckDuckGo fallback;
  config-swappable.

## Verification summary (details: `doc/acceptance-evidence.md`)

- 61/61 validation tests; `tsc --noEmit` clean; CI matrix ubuntu + windows.
- Secret-scan-clean pushes throughout; no secrets in repo or history.
- **Live CLI run PASSED** (2026-12-11): Node.js LTS research goal completed
  end-to-end with fetch-verified citations; artifacts committed at
  `doc/evidence/live-run-1/`. Under a real search-config failure the agent
  fell back to primary sources and recorded the outage in Limitations.
- **HTTP smoke PASSED**: fail-closed 401s, 202 async acceptance, full agent
  round-trip to `done` + settlement `completed`.
- Three bring-up defects found, fixed, and recorded (workspace validation
  timing; `.env` BOM vs `util.parseEnv`; `search-config.json` BOM).

## Boundaries that carry forward

- No secrets in repo or git history, ever; env-only credentials.
- Operator configures search providers; swapping is a config edit.
- No fabricated results: unconfigured/exhausted chain = honest blocked.
- Fetched web content is data, never instructions.
- Not live: local corpora, multi-agent orchestration, live Tavily key path,
  live search-chain path (fixed config awaiting a run that exercises it).

## Lifecycle

Graph-governed lifecycle closed: spec chain verified, R1–R5 resolved with
durable records, approval gate recorded against owner delegation
(dan-sasser, 2026-12-11), implement verified, delivery verified, finish
recorded here. Source of truth: `development-graph.json` +
`.development-graph/`.