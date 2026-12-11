# R2 — Evidence format for citations

Status: **resolved 2026-12-10** (owner delegated: "make the best decisions on
all of these"). Decision: **fetch-and-verify per material claim.**

## Question

What exactly makes a citation "evidence" in this agent: search snippet,
fetched page, or fetched-and-verified content — and what does the evidence
ledger record per citation?

## Context

The sibling's completion gate keys on green checks; the research analogue
must key on citations that actually support claims. The acceptance spec (A1/A2)
assumes fetch-verified citations; the precise record shape is the open part.

## Options

1. **Snippet-level**: citation = URL + search snippet. Cheap; snippets can
   drift from page content and cannot prove a claim.
2. **Fetch-level**: citation = URL + fetched content + timestamp; the gate
   checks the fetch succeeded. Better, but a successful fetch does not prove
   the claim appears in the content.
3. **Fetch-and-verify**: citation = URL + retrieved content + timestamp +
   the supported claim; the gate checks the claim is present in the retrieved
   content (or is explicitly flagged unsupported). Strongest; more work per
   citation.

## Recommendation

Option 3, with a bounded cost: verify per material claim (not per sentence),
store a content digest plus the extracted supporting passage in the evidence
ledger, and allow explicit "unsupported" flags so the agent can report
honestly instead of padding citations.

## Decision (2026-12-10)

Option 3 (fetch-and-verify), bounded: verify per **material claim** (not per
sentence). The evidence ledger records per citation: URL, retrieval
timestamp, retrieved-content digest, and the extracted supporting passage.
Claims the retrieved content does not support must be explicitly flagged
unsupported in the report — padding citations is a defect, honesty is not.
Cost bound: fetch count scales with material claims, not sentence count.

## Consumers

Graph binding (downstream work that changes when this decision changes):
`implement`, `verify-delivery`. The acceptance-spec wording (A1/A2) also
consumes this decision as authored input; re-authoring it later is a governed
mutation, not a scheduling edge.