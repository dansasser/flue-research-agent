# R6 — RAG workflow: retrieval sources + scoring system

Status: resolved (owner direction 2026-12-11: "add a rag workflow ... includes
GitHub, context7, a local memory store ... leave a space ... you need to
understand how a rag scoring system works"). Decisions below are the agent's,
made under the standing delegation; each is reversible and recorded here.

## What "not just look here, look there" means

A sequential "try source A, then B, then C" pipeline has no notion of
*which* retrieval is worth the agent's attention. A real RAG scoring system
answers four questions per candidate, before anything reaches the model:

1. **Does it match the question?** (query relevance)
2. **Is the source worth trusting?** (authority)
3. **Is it still current?** (recency)
4. **Do I already have this?** (diversity — five near-duplicates are waste)

Then it *fuses* those signals into one comparable score, *selects* under a
budget with a diversity penalty, and *refuses* to return anything below a
quality threshold — an honest empty result beats padding.

## The scoring model (v0.1: deterministic, dependency-free, pluggable)

Every retriever emits `RagCandidate`s (text + source metadata + whatever
quality signals the source itself provides). The scorer computes, per
candidate, three normalized 0..1 components:

- **Query match** — lexical relevance: IDF-style token coverage of the query
  in the candidate's text + title (title matches count double; substring
  containment earns a bonus). Deterministic and inspectable — no hidden
  embedding model. The interface leaves a slot for a pluggable semantic
  scorer later (embeddings via a configured provider, same config-swappable
  rule as search providers).
- **Authority** — source trust, two layers: a per-kind base (Context7
  curated docs > GitHub repos > project memory > generic http) modulated by
  signals the source itself supplies. Context7 verifiably ships
  `trustScore` (0..10), `verified`, `stars`, `benchmarkScore` per library
  (probed live 2026-12-11: `GET https://context7.com/api/v1/search?query=`);
  GitHub ships `stargazers_count`, `updated_at`, owner. The operator can
  override per-source trust in config. We consume the source's own scoring
  rather than inventing a parallel one.
- **Recency** — exponential decay from the source's `updatedAt`
  (half-life configurable, default 180 days); unknown date = neutral 0.5,
  never zero (absence of a date is not evidence of staleness).

**Fusion** — weighted sum `w_q·queryMatch + w_a·authority + w_r·recency`
(defaults 0.5 / 0.3 / 0.2; configurable). Weights are explicit and
testable, not buried.

**Selection** — greedy MMR (maximal marginal relevance): repeatedly pick the
highest-scoring candidate above `minScore`, maximizing
`λ·composite − (1−λ)·maxSimilarity(selected)` (token cosine similarity).
This is what stops "look here, look there, look here again": a near-duplicate
of an already-selected candidate is penalized and can be dropped as
`duplicate` with a recorded reason.

**Threshold + honesty** — candidates below `minScore` are dropped with
`droppedReason: below-threshold`; if nothing survives, the tool returns an
honest empty result naming what was tried and why nothing scored — the agent
reports that rather than citing weak material. Per-source failures (auth,
rate limit, outage) are collected and reported, never swallowed — same
honesty rule as the search chain.

## Retrieval sources (owner-named, operator-configured)

Config file `rag-config.json` (gitignored; example shipped) — same
philosophy as R1/R5: **the operator configures sources; the agent ships
none.** Each source: `name`, `kind`, `enabled`, credential env-var *name*
(never an inline key), optional trust override.

- **`context7`** — two-step live-verified flow: `GET /api/v1/search?query=`
  → pick top libraries (by Context7's own score, bounded) → `GET
  /api/v1/{id}?topic={query}&tokens=N` → doc snippets as candidates.
  Consumes `trustScore`/`verified`/`lastUpdateDate`. Optional
  `CONTEXT7_API_KEY` (higher rate limits; keyless works, probed).
- **`github`** — `GET https://api.github.com/search/repositories?q=`
  (token via `GITHUB_TOKEN` env raises limits; keyless works at low rate),
  then bounded README fetches for the top repos so candidates carry real
  text to score, not just descriptions. Stars/updated_at feed authority +
  recency.
- **`memory` (the slot)** — the local memory store arrives later via the
  orchestrator. The contract is the `RagRetriever` interface: `name`,
  `kind`, `retrieve(query, opts) → candidates`. The v0.1 adapter accepts an
  HTTP endpoint the orchestrator serves (`GET {endpoint}?q=` → JSON
  candidates); with no endpoint configured the source is honestly skipped
  with a named reason (`memory source not configured`), never faked. Any
  future RAG source (vector DB, internal wiki, ticket system) is a new
  adapter behind the same interface + a config entry — no agent change.

## Integration with the evidence model (R2 unchanged)

RAG output is **ranked leads with a transparent score breakdown** — never
evidence. The agent must still fetch + verify passages before citing (R2).
What scoring changes is *attention allocation*: which leads are worth
spending fetches on, in what order, and why — the breakdown travels with
each lead so the report can state selection rationale, and unavailable
sources appear in Limitations.

## Bounds

`maxCandidatesPerSource`, `topK`, `minScore`, `lambda`, weights, recency
half-life, and a per-session `maxRagQueries` budget — all config, all
enforced. Retrieval never loops unbounded; a failed source never blocks the
others (parallel, allSettled).

## Rejected alternatives

- **Embeddings-first scoring (v0.1)** — bakes in a model provider, contradicts
  the config-swappable rule, and adds a dependency + latency before the
  lexical/authority/recency model has even been exercised. Slot left open.
- **Cross-encoder reranker** — same objection; also needs a served model.
  Same slot.
- **Hard-coded source list in code** — violates R1's operator-configures rule.
- **Score-free sequential lookup** — exactly what the owner rejected.