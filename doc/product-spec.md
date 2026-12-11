# Product spec — flue-research-agent

Status: first pass (specification phase). Lifecycle truth: `development-graph.json`.

## Problem

Research tasks end in one of two bad places: an answer with no traceable
sources (hallucination-shaped), or a dump of links with no claim-to-source
binding. An operator — or, later, an orchestrator — needs research that is
**evidence-backed by construction**: every material claim traceable to a
retrieved source, and an honest "I couldn't find it" when sources don't
support the goal.

## Actors

- **Operator**: runs research goals directly (CLI or HTTP), on any computer.
- **Future orchestrator** (separate project): dispatches research goals and
  coding goals as units of work; consumes this agent's settlement reports.

## Outcomes (what "done" means)

1. A research report for the goal, written into the workspace.
2. Every material claim in the report bound to a cited source that was
   **actually retrieved** (fetch-verified), with retrieval timestamp.
3. When sources are unavailable or contradict the goal: a precise
   `report_blocked` — never a fabricated completion.
4. Bounded runtime: iteration caps and a no-progress detector, always.

## Scope (v0.1)

A single-goal web-research agent sharing the flue-coding-agent skeleton:
bounded act→recheck loops, evidence-gated task graph, honest blocked exits,
dispatch-ready briefing contract (goal / workspace / budget), CLI + HTTP
(bearer, fail-closed) + sqlite sessions, workspace-confinement guard on file
tools. Research-specific tools: operator-configured web search (primary + fallback chain, decision R1),
web fetch, report writing, and an evidence validator (citations must resolve to
retrieved content).

## Non-goals (v0.1)

- Fleet/orchestration (a separate, later project; this agent is a dispatch
  target, not a coordinator).
- Browsing UI, interactive sessions, or browser automation.
- Local-corpus / codebase research (open decision R4).
- Pricing, compliance, or certification claims of any kind.
- Multi-provider model routing (single Connect endpoint seam).

## Requirements (status: proposed until verified by the acceptance contract)

- R-1 Produce a cited report per research goal (evidence = retrieved sources).
- R-2 Refuse completion without validated citations (evidence gate).
- R-3 Exit honestly when the goal is unsupported (blocked report).
- R-4 Stay bounded (caps + no-progress detection).
- R-5 Accept a structured briefing; emit machine-readable settlement.
- R-6 Run unchanged on Windows and Linux.
- R-7 Keep secrets out of the repo and its history; fail closed on HTTP.