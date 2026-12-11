# R4 — Research scope: web-only vs local corpus

Status: **resolved 2026-12-10** (owner delegated: "make the best decisions on
all of these"). Decision: **web-only for v0.1.**

## Question

Is the research agent web-only in v0.1, or may it also read a local corpus
(files, repos, documents supplied by the operator/orchestrator)?

## Context

The orchestrator may eventually dispatch "research this repo" or "research
these documents" goals. Scope creep here would blur this agent with the
coding agent's job and enlarge the evidence gate.

## Options

1. **Web-only v0.1**: research = public web sources. Smallest gate, clearest
   identity; corpus goals go to the coding agent or a later version.
2. **Web + operator-supplied local files** (read-only, inside the workspace):
   covers corpus goals; the evidence gate must handle local sources too.
3. **Web + local + repo browsing**: overlaps the coding agent; rejected as
   scope blur.

## Recommendation

Option 1 for v0.1 (web-only), with the workspace already available so a
local-source backend can be added later behind the same search/fetch
interface without changing the gate's shape.

## Decision (2026-12-10)

Web-only for v0.1. The workspace stays available so a local-source backend
(operator-supplied files/repos) can be added later behind the same
search/fetch interface without changing the evidence gate's shape. Corpus
goals belong to the coding agent or a later version; blurring them here would
enlarge the gate and duplicate the sibling's job.

## Consumers

Graph binding (downstream work that changes when this decision changes):
`implement`. The product-spec scope wording also consumes this decision as
authored input; re-authoring it later is a governed mutation, not a scheduling
edge.