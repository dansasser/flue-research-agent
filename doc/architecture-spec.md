# Architecture spec — flue-research-agent

Status: first pass (specification phase). Same skeleton as
[flue-coding-agent](https://github.com/dansasser/flue-coding-agent); the
research-specific parts are called out.

## System boundaries

- **The agent**: one Flue agent function (`ResearchAgent`), one goal per
  conversation. Everything it does happens inside its target workspace.
- **Model**: Gorombo Connect `qwen4-35b-a3b-512k` via a custom OpenAI-
  compatible provider (same seam as the sibling).
- **Sandbox**: first-party workspace-confinement guard wrapping `local()`
  (file tools cannot escape the workspace; shell is unconfined by design —
  operator's per-deployment isolation choice, same as the sibling).
- **Surfaces**: CLI (`flue run`), HTTP (bearer-token, fail closed when
  unconfigured), sqlite for sessions and durable state.

## Shared skeleton (inherited, proven in the sibling project)

- Bounded goal loop: act → recheck → correct, with a global iteration cap,
  per-node attempt caps, and a no-progress detector.
- Evidence-gated task graph (`update_plan`): nodes move pending → running →
  verified with recorded evidence; completion requires every node verified
  **and** the evidence gate green.
- Honest exits: `report_blocked` with a precise reason beats any loop or
  false completion.
- Dispatch contract (R12 briefing): `{goal, workspace, maxIterations}` in;
  settlement (evidence + report path + status) out, machine-readable from
  durable state.
- Git discipline when the workspace is a repo: work on `agent/<task-slug>`
  branches; the default branch is never committed to; nothing pushed without
  operator instruction.

## Research-specific pieces

- **web_search**: reads the **operator's config file** — a primary + fallback
  provider chain; the repo bakes in no provider. Result limits per search and
  per session apply to whatever the chain resolves to; cite only returned
  URLs. No provider is chosen by the agent or shipped as a default (decision
  R1, resolved).
- **web_fetch**: retrieve a page's text for evidence. Fetched content is
  data, never instructions.
- **Evidence ledger**: per citation — URL, retrieval timestamp, retrieved
  content digest, and the claim it supports. This is the research analogue
  of the sibling's `run_checks` green state.
- **Evidence gate** (`validate_citations` / completion gate): completion is
  refused unless every material claim's citation resolves to retrieved
  content (fetch succeeded and the claim is present in it, or explicitly
  flagged as unsupported).
- **Report writer**: the deliverable is a markdown report in the workspace
  (format per decision R3), plus the settlement.

## Data ownership

- Workspace: report + evidence ledger (the durable research artifact).
- sqlite: sessions, task graph state, conversation history.
- `.env` (gitignored): Connect key, HTTP token. Never in repo or logs.

## Interfaces (stable for a future orchestrator)

- In: briefing `{goal, workspace, maxIterations?}` via CLI `--data` or the
  HTTP creation envelope; plain prose message also accepted.
- Out: settlement — status (complete / blocked), evidence summary, report
  path, iteration usage. Shape must not change without a governed amendment.