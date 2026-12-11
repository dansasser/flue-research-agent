# R1 — Search provider selection

Status: **resolved by owner direction, 2026-12-10.** (Lineage state below:
the catalog/manifest status flip and the verifier-consumption wiring happen
together at spec approval, via the prepared governed mutation — the tooling
couples "resolved" to verifier consumption, and consumption wiring requires
initialized runtime state, which belongs to the approval gate.)

## Question

How does the research agent choose which search provider(s) to use?

## Owner direction (2026-12-10)

The agent does **not** ship a chosen provider, and the project does not pick
one. Instead the operator configures it: a **configuration file with a primary
and a fallback** (a chain), and the operator puts whatever they want in that
file. The agent reads the chain at run time; the repo bakes in no provider
name in code, config samples, or documentation.

## Consequences (derived, not new decisions)

- The search tool's backend is whatever the configured chain resolves to;
  provider-specific behavior (result shape, rate limits, challenge pages) is
  handled per configured provider, and failure degrades honestly (blocked
  report), never silently.
- A shipped sample config carries placeholders only (primary/fallback empty),
  like `.env.example`.
- If no provider is configured, the search tool has no backend: the agent
  reports blocked honestly rather than inventing results or falling back to an
  unconfigured provider. (This follows the agent's existing honesty rule; if
  the owner wants a different unconfigured behavior, that is a new direction,
  not assumed here.)

## Provider interface (owner direction, 2026-12-10)

The search tool reads a **config file with slots: a primary and fallback(s)**.
Each slot names a provider the way any API would be named: a provider **kind**,
its **endpoint**, and its **credential** (keyless providers carry none). The
agent ships no chosen provider; choosing or swapping a provider is a config
edit, not a code change.

- **DuckDuckGo becomes one provider** — the proven direct-call logic from the
  sibling agent, wrapped to the same uniform interface (keyless).
  Packaging is an **open design decision** (owner, 2026-12-10: Flue gives us
  the option to have tools and skills; we decide which one is better for this):
  1. Flue **tool** — executable provider code registered with the agent.
  2. Flue **skill** — a folder that may carry code plus instructions; the unit
     of shippable/installable capability.
  3. Local search-API service — only worth it if a shared service is ever
     wanted; it adds a running component to every deployment.
  The choice — and whether the DDG provider ships separately from the agent at
  all — is made at implementation time with a real comparison of how Flue
  loads and enables each. Nothing is pre-picked here.
- **Primary provider: owner to choose later.** Selection criteria as stated by
  the owner: good for deep research, at least one free tier usable now, paid
  credits a possible later option. No candidate is pre-picked.

## Evidence

Owner direction in conversation, 2026-12-10 ("we set up a configuration file
that gives us a primary and a fallback and then we can put in that file
whatever we want"). Supersedes the earlier framing of this record, which
offered provider menus — rejected by the owner as the wrong shape for a public
repo.

## Lineage state

- Decision record: resolved (owner direction, cited above).
- Catalog (`decisions.json`) + manifest: remain `open` until spec approval;
  the validator requires catalog and manifest statuses to agree, and requires
  the verification node to consume every resolved decision.
- Prepared governed mutation: `mutation-r1-resolve.json` (previewed) — adds
  the R1 decision artifact to `verify-specification-set` inputs and the
  consumes edge from `resolve-r1-search-backend`. Applied at approval, in the
  same governed transaction group as runtime initialization.

## Consumers

Graph binding: `implement` (search tooling reads the operator config).