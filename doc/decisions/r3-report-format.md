# R3 — Report format and settlement payload

Status: **resolved 2026-12-10** (owner delegated: "make the best decisions on
all of these"). Decision: **fixed-section markdown report + JSON ledger
sidecar; stable settlement fields.**

## Question

What shape does the delivered research report take, and what exactly is in
the machine-readable settlement an orchestrator would consume?

## Context

The sibling settles with an evidence summary + status in durable state. The
research deliverable is a report, so the settlement must name it and the
report format must be specified enough to verify (A1).

## Options

1. **Free-form markdown report** + settlement naming the path. Simple;
   verification of "every claim cited" relies on the gate reading the report.
2. **Structured report** (fixed sections: question, findings, per-claim
   citations, limitations) + settlement with path + citation count + status.
   Verifiable structure; slightly less flexible prose.
3. **Both**: structured markdown sections + machine-readable ledger sidecar
   (JSON) next to the report.

## Recommendation

Option 3 in lightweight form: markdown report with fixed sections (question,
findings, citations, limitations) plus a JSON evidence ledger sidecar in the
workspace; settlement carries status, report path, ledger path, citation
count, iteration usage. This keeps the human-readable artifact honest and the
orchestrator-facing payload stable.

## Decision (2026-12-10)

Markdown report with fixed sections — **question, findings, citations,
limitations** — plus a JSON evidence-ledger sidecar next to it in the
workspace. Settlement carries: status (complete/blocked), report path, ledger
path, citation count, iteration usage. The human-readable artifact stays
honest; the orchestrator-facing payload stays stable across versions.

## Consumers

`implement` (report writer + settlement), `verify-delivery` (verifies report
and ledger exist and agree).