# Acceptance evidence — flue-research-agent

Real runs, real results. Each entry states what was run, what happened, and
what was fixed. Nothing here is simulated.

## Static validation (every increment)

- `npm run check:types` — clean (tsc --noEmit, TypeScript 7).
- `npm run test:validation` — 61/61 green as of commit `76a59a8`
  (provider-config 12, evidence-ledger 10, web-search 7, web-fetch 3,
  git-gate/guard/http-auth/load-env ported suites 29).
- CI: `.github/workflows/ci.yml` runs both on ubuntu-latest and windows-latest
  (platform-neutral rule enforced by the pipeline, not just claimed).
- Secret scan before every push (patterns: OpenAI-style keys, AWS keys, PEM
  headers, inline `TAVILY_API_KEY=`/`CODE_AGENT_HTTP_TOKEN=` values). All
  pushes so far: SCAN CLEAN.

## Bring-up run 2026-12-11 (Windows, live) — exposed two real defects

Goal: current Node.js LTS version + codename from official public sources.
Launcher: file-based (PowerShell 5.1 mangles inline JSON `--data` args — the
same trap the sibling repo documented).

1. **Defect: workspace validated too early.** `loadConfig()` threw at module
   load because the *default* workspace did not exist, before the briefing's
   `workspace` override could resolve. Fixed: the agent validates the final
   resolved workspace (briefing wins), commit `64c5e5f`.
2. **Defect: `.env` BOM breaks the flue CLI's env parser.** A `.env` written
   with PowerShell 5.1 `Set-Content -Encoding utf8` carries a UTF-8 BOM;
   Node's `util.parseEnv` (used by the flue CLI) then sees the first key as
   `\ufeffGOROMBO_CONNECT_API_KEY` and the run fails with
   "API key auth failed ... not set" even though the file looks correct.
   Fixed: `.env` rewritten with node (LF, no BOM), verified through the same
   parser the CLI uses (`parseEnv` returns the correct keys).

Both defects are environment/plumbing findings, not design changes; they are
recorded here and in `doc/STATUS.md` because a public repo's value is partly
its honest failure history.

## Live end-to-end run (pending completion)

The relaunched run (fresh instance id after the failed bring-up attempt left
one behind) is in flight. When it completes, this section records:

- the goal as briefed,
- the tool trace (searches served by which provider, skips with reasons,
  fetches with digests),
- the report + evidence-ledger sidecar contents,
- the evidence-gate result and completion evidence,
- anything that failed and why.