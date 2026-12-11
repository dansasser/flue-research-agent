# Open questions — flue-research-agent

Status: first pass (specification phase). Unknowns stay unknown here; they
are not silently resolved.

## Unknowns / assumptions (classified, not invented)

- **Assumption (supplied):** the flue-coding-agent skeleton transfers to a
  research agent (bounded loops, evidence gate, honest exits, briefing
  contract). Basis: proven live in the sibling on Windows + Linux. Not yet
  re-proven here.
- **Assumption (supplied):** direct DuckDuckGo search is reachable from
  operator machines without evasion. Basis: sibling's web_search amendment.
  Failure mode is honest blocked exit, not evasion.
- **Unknown:** whether a search-API backend (Brave/Tavily/Serper via env
  var) is ever warranted → decision R1 (open).
- **Unknown:** whether research should read local corpora / repos in any
  version → decision R4 (open); v0.1 is web-only.
- **Unknown:** the orchestrator's exact interface expectations. v0.1 keeps
  the briefing/settlement contract stable; the orchestrator is a separate
  future project (owner: "we'll decide later how they all orchestrate").

## Assumptions that must not become facts

- That fetch-verified citations are cheap enough for long reports (budget
  question for implementation).
- That one research goal fits one conversation (the sibling's unit of work;
  multi-goal research is the orchestrator's job, not this agent's).

## Risks carried forward

See `doc/constraints-and-risks.md` (injection via fetched pages, citation
rot, search fragility, environment quirks).

## Decision inventory

| ID | Title | Status | Affected nodes |
|---|---|---|---|
| R1 | Search backend | open | implement |
| R2 | Evidence format for citations | open | implement, verify-delivery |
| R3 | Report format and settlement payload | open | implement, verify-delivery |
| R4 | Research scope: web-only vs local corpus | open | implement |

(The upstream spec docs also consume these decisions as authored input; the
graph binding lists only downstream nodes whose *work* changes when a
decision changes — upstream re-authoring is a governed mutation, not a
scheduling edge.)

Records: `doc/decisions/r1-search-backend.md`,
`doc/decisions/r2-evidence-format.md`, `doc/decisions/r3-report-format.md`,
`doc/decisions/r4-research-scope.md`.