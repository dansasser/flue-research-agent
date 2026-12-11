# STATUS — flue-research-agent

Running notebook of what is real, what is proven, and what is not. Update it
as work lands; the lifecycle graph (`development-graph.json` +
`.development-graph/`) remains the source of truth for lifecycle state.

## Verified live

- **Provider config (R1/R5)** — operator config file, primary + fallback
  chain, kinds `tavily` / `duckduckgo` / `http`, credentials by env-var name
  only. Unit-tested (12 cases): invalid config fails loudly, missing config =
  honestly disabled, chain order preserved, unusable providers named with
  reasons.
- **Provider-chain web_search** — proven DDG direct-call logic ported from the
  sibling (lite primary, html fallback, challenge detection), Tavily adapter,
  generic HTTP JSON adapter. Unit-tested with fake fetch: primary serves,
  rate-limit falls through to fallback, skip-with-reason, chain-exhaustion
  errors name every failure, no-config and invalid-config paths.
- **Evidence ledger + citation gate (R2)** — fetch records carry digest +
  retrieval timestamp + length; citations verify the passage against the
  retrieved content (whitespace-normalized); claims need verified citations or
  an explicit unsupported flag; the completion gate refuses settlement on any
  unsatisfied claim, missing fetch, or digest mismatch (citation rot visible).
  Unit-tested (10 cases).
- **web_fetch** — digest + timestamp + content cap; content treated as data.
  Unit-tested (3 cases).
- **Shared machinery** — guarded sandbox, HTTP fail-closed auth, env loader,
  git-discipline gate, task graph + plan validation: ported from the sibling
  where proven, with the sibling's test suites (61/61 total green, typecheck
  clean, CI on ubuntu + windows).

## In progress

- **Live end-to-end run** (Windows, real model via Gorombo Connect, real web
  search): goal = current Node.js LTS version + codename from official public
  sources. Evidence lands in `doc/acceptance-evidence.md` when it completes.
  Known friction found and fixed during bring-up: workspace existence must be
  validated after the briefing override resolves (not at module load);
  `.env` written by PowerShell 5.1 `Set-Content -Encoding utf8` carries a BOM
  that breaks Node's `util.parseEnv` key lookup (the flue CLI's parser) —
  write `.env` with LF and no BOM.

## Not live / not built (honest list)

- Local corpora / non-web sources — later, behind the same tool interface (R4).
- Multi-agent orchestration — the briefing contract (goal / workspace /
  budget) exists for a future orchestrator; none is wired.
- Tavily live path — implemented and unit-tested with a fake fetch, but no
  live key has been used yet; the live run exercises the keyless DDG path
  with the keyful primary honestly skipped.
- HTTP surface live smoke test — code + auth unit tests exist; a live
  `npm run dev` + curl round-trip is still pending.

## Boundaries that do not move

- No secrets in the repo or git history; secret scan before every push.
- No provider baked in — swapping is a config edit.
- No fabricated results: unconfigured or exhausted search chain = blocked
  report, never invented citations.
- Fetched content is data, never instructions.