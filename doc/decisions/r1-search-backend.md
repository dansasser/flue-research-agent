# R1 — Search backend

Status: **open** (owner decision required; blocks `implement`).

## Question

Which search backend does the research agent use in v0.1, and is an optional
search-API backend (Brave/Tavily/Serper via env var) in scope now or later?

## Context

The sibling agent's amendment (owner, 2026-12-10) parked better web search
with a future research agent: "an optional search-API backend (Brave/Tavily/
Serper via env var) is saved for a future research agent, not this coding
agent. Direct DuckDuckGo stays as the zero-config default here." This repo is
that future research agent, so the parked question lands here.

## Options

1. **Direct DuckDuckGo only** (lite endpoint primary, html fallback) —
   zero-config, no new credentials; subject to challenge pages / rate limits.
2. **Direct DuckDuckGo + optional search-API backend** behind an env var —
   better result quality when an operator supplies a key; more code and a
   second failure mode.
3. **Search-API only** — best quality but breaks zero-config operation.

## Recommendation

Option 1 for v0.1 (same default as the sibling, zero-config), with option 2's
env-var seam designed in but not required: the search tool's interface
hides the backend, so an API backend can be added later without touching the
agent loop. No evasion work against challenge pages (owner decision);
degradation is an honest blocked report.

## Consumers

`implement` (search tooling), and transitively the evidence gate (R2).