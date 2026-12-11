# R5 — Primary search provider (recommended default)

Status: **resolved 2026-12-10** (owner delegated: "make the best decisions on
all of these"). The choice is a *recommended default*; the operator's config
file overrides it freely (decision R1).

## Decision

- **Primary: Tavily** — free tier 1,000 credits/month, no card required,
  ~100 req/min, results shaped for LLMs, and built-in content extraction that
  directly feeds the fetch-and-verified evidence ledger (R2). Paid path later:
  pay-as-you-go credits (~$0.008/credit).
- **Fallback: DuckDuckGo** — keyless, zero-config, the proven direct-call
  logic; carries searches when the primary quota is exhausted or fails.
- The chain is config-defined (primary + fallbacks); this record sets the
  recommended default, not a baked-in provider.

## Evidence (web research, 2026-12-10)

- costbench.com "Best Free Search APIs for AI Agents" (Nov 2026): Tavily —
  1,000 credits/month, no card, 100 req/min, LLM-shaped results; called the
  best free search API for most agents.
- tavily.com: real-time search engine for AI agents; web search + content
  extraction.
- exa.ai blog: search = 1 credit, advanced = 2; results include extracted
  page content; pay-as-you-go ~$0.008/credit.
- Brave Search API: $5/1K requests; sources conflict on free tier (one lists
  no free tier + card required; another lists $5/mo credits) — rejected as
  primary on conflicting free-tier evidence.
- Exa: strong for semantic discovery; free allowance ~1,000 basic searches —
  viable alternative; kept as a documented candidate, not the default, because
  Tavily's extraction + free-tier clarity wins for evidence-backed research.

## Criteria the owner set (2026-12-10)

Good for deep research; at least one free tier usable now; paid credits a
possible later option. Tavily meets all three; the swap path stays config-only.

## Consumers

Graph binding: `implement` (provider config + Tavily adapter kind).