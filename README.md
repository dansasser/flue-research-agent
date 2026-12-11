# flue-research-agent

![Node ≥ 22.19](https://img.shields.io/badge/node-%E2%89%A522.19-brightgreen)
[![License: ISC](https://img.shields.io/badge/license-ISC-blue)](LICENSE)
![Built with Flue](https://img.shields.io/badge/built%20with-Flue-8a63d2)

**A goal-completion research agent built on [Flue](https://flueframework.com).**
Give it a research goal; it searches, fetches, and builds a cited report where
every material claim is bound to a **retrieved** source — or it reports
blocked honestly. Search results are leads; evidence is fetch-verified.

![status](https://img.shields.io/badge/status-initial%20delivery%20verified%20%C2%B7%20RAG%20retrieval%20live-brightgreen)

## What makes it different

- **Evidence is cited sources, not green checks** — a citation binds a claim to
  a passage that provably appears in content fetched for that URL. Passages
  that aren't in the retrieved content are refused; unsupported claims must be
  explicitly flagged. Padding citations is a defect; honesty is not.
- **Scored RAG retrieval, not "look here, look there"** — a retrieval
  workflow over Context7 library docs, GitHub repos, and a memory-store slot
  (the orchestrator plugs its local store in later). Every candidate is
  scored on **query match + source authority + recency**, fused, then
  selected under a threshold with MMR diversity — so five near-duplicates
  can't crowd out the answer, curated docs outrank random repos, and stale
  results sink. The score breakdown travels with every lead, and anything
  below threshold is dropped honestly instead of padded.
- **Operator-configured search** — the agent ships no provider. A config file
  defines a primary + fallback chain (any provider you want); the chain is
  walked honestly, with every failure and skip named. RAG sources are
  configured the same way (`rag-config.json`).
- **Bounded by construction** — iteration caps, per-node attempt caps, and a
  no-progress detector. A clear blocked report beats an eternal loop.
- **Same skeleton as [flue-coding-agent](https://github.com/dansasser/flue-coding-agent)** —
  evidence-gated task graph, honest `report_blocked`, dispatch-ready briefing
  contract (goal / workspace / budget), CLI + HTTP (bearer, fail-closed) +
  sqlite sessions, workspace-confinement guard on file tools.

## Quickstart

Requires **Node ≥ 22.19** and a [Gorombo Connect](https://connect.gorombo.com)
API key.

```bash
git clone https://github.com/dansasser/flue-research-agent && cd flue-research-agent
npm install
cp .env.example .env        # fill in your keys (never commit .env)
cp search-config.example.json search-config.json   # then edit the provider chain
cp rag-config.example.json rag-config.json         # then edit the RAG sources
```

Run a research goal:

```bash
npm run agent -- -m "Research whether X is true, with citations." \
  --data '{"workspace":"./workspaces/my-goal"}'
```

Or drive it over HTTP (dev server on port 5173; the last path segment is a
conversation id you choose):

```bash
npm run dev

curl -X POST http://localhost:5173/agents/research/my-task-1 \
  -H "Authorization: Bearer $CODE_AGENT_HTTP_TOKEN" \
  -H "content-type: application/json" \
  -d '{"kind":"user","body":"Research whether X, and report with citations."}'
```

The HTTP surface **fails closed**: no `CODE_AGENT_HTTP_TOKEN` configured → 503
before routing; wrong or missing bearer token → 401.

## Search & RAG provider config

`search-config.json` (gitignored; example shipped) defines the web-search
chain:

```json
{
  "providers": {
    "primary": { "kind": "tavily", "api_key_env": "TAVILY_API_KEY" },
    "fallbacks": [ { "kind": "duckduckgo" } ]
  }
}
```

Kinds: `tavily`, `duckduckgo` (keyless), `http` (generic JSON endpoint,
`base_url` required). Credentials are referenced **by env-var name** — keys
never live in the config file or the repo. Unconfigured chain → the search
tool says so honestly; the agent reports blocked rather than inventing results.

`rag-config.json` (gitignored; example shipped) defines the scored RAG
sources: `context7` (library docs), `github` (repos + README fetches),
`memory` (the slot for the orchestrator's future local store — unconfigured =
honestly skipped), and a generic `http` escape hatch. Scoring weights,
threshold, top-k, MMR lambda, recency half-life, and per-session query budget
are all configurable there. See `doc/decisions/r6-rag-workflow.md` for the
scoring model.

## Security posture

**Enforced:** workspace-confinement guard on file tools; fail-closed HTTP
bearer auth; credentials via environment only (no secrets in repo or history,
secret-scanned pushes); fetched web content treated as data, never
instructions; citations verified against retrieved content.

**Not enforced, by design:** shell commands are unconfined (the operator's
per-deployment isolation choice — same posture as the sibling agent).

## Status

Specification approved (graph-governed; decisions R1–R5 resolved with durable
records). Implementation validated live: a real research run completed with
fetch-verified citations (`doc/evidence/live-run-1/`), and the HTTP surface
passed a live fail-closed + round-trip smoke test — see
[`doc/acceptance-evidence.md`](doc/acceptance-evidence.md). Full history and
boundaries: [`doc/STATUS.md`](doc/STATUS.md) and the lifecycle graph
(`development-graph.json`).

## Docs

- `doc/product-spec.md`, `doc/architecture-spec.md`, `doc/acceptance-spec.md`,
  `doc/constraints-and-risks.md`, `doc/open-questions.md`
- `doc/decisions/` — R1–R6 durable decision records
- `AGENTS.md` — operator/agent handoff brief

## License

ISC © 2026 Dan Sasser — see [LICENSE](LICENSE).