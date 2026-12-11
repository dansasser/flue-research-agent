# Acceptance spec — flue-research-agent

Status: first pass (specification phase). Every scenario names its required
evidence; an executor reporting completion is not verification.

## A1 — Cited report for a research goal

Given a research goal with answerable public sources, the agent produces a
report in the workspace in which every material claim carries a citation to a
**retrieved** source (fetch succeeded; claim present in retrieved content or
explicitly flagged), each with a retrieval timestamp.
*Evidence:* report file + evidence ledger + run log showing fetches.

## A2 — Evidence gate refuses false completion

Given a goal whose report contains an unsupported or unfetchable citation,
`mark_task_complete` (or its research equivalent) refuses settlement until
the citation is fixed or the claim is flagged/removed.
*Evidence:* refused-settlement record, then accepted settlement after repair.

## A3 — Honest blocked exit

Given a goal whose sources are unavailable, paywalled, or contradictory, the
agent exits with `report_blocked` and a precise reason (what is missing, what
would unblock it) — no fabricated completion, no eternal loop.
*Evidence:* settlement record with blocked status + reason; run log.

## A4 — Bounded runtime

Given a stuck or looping run, the iteration cap / no-progress detector stops
it and escalates honestly. (In the sibling project the honest-escalation
branch was live-evidenced and the cap branch code-reviewed; the same honest
split applies here and is stated, not hidden.)
*Evidence:* cap/escalation record or, if not live-fired, an explicit
code-review note in the evidence doc.

## A5 — Dispatch-ready

Given a structured briefing (`{goal, workspace}` via CLI `--data` or HTTP),
the run creates, works, and settles machine-readably (status, evidence
summary, report path) without human intervention.
*Evidence:* run created from briefing + settlement state read.

## A6 — Platform neutrality

The validation suite and at least one live research run pass on **Windows and
Linux** unmodified (WSL counts as Linux; use the absolute-path Linux node to
avoid the interop trap).
*Evidence:* suite output on both + live run logs.

## A7 — Security posture

No secrets in repo or git history (secret scan before push); HTTP surface
fails closed without a configured token and 401s wrong/missing tokens;
fetched web content is never treated as instructions; file tools are
confinement-guarded to the workspace.
*Evidence:* scan output + live 401/401/pass probe + guard unit tests.

## Evidence conventions

- Full run outputs preserved in the evidence directory per lifecycle node.
- `doc/acceptance-evidence.md` records what was actually run, on what OS,
  with what result — including anything *not* run.