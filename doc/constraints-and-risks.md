# Constraints and risks — flue-research-agent

Status: first pass (specification phase).

## Hard constraints

- **Public repo**: no keys or secrets in the repo or its git history, ever.
  Credentials via environment only (`.env`, gitignored; `.env.example` with
  placeholders). Secret scan before every push. (Same rule as the sibling
  repo; owner amendment.)
- **Platform neutrality**: must run on Windows and Linux unmodified. The
  sibling project proved the pattern (full suite + live runs on both); the
  WSL node-interop and NAT quirks are recorded there and must be respected.
- **Model seam**: single provider — Gorombo Connect, `qwen4-35b-a3b-512k`
  (OpenAI-compatible chat completions). No multi-provider routing in v0.1.
- **Bounded by construction**: iteration caps, per-node attempt caps,
  no-progress detector. An eternal loop is a defect, not a feature.
- **No compliance/pricing claims** anywhere in docs or marketing.

## Risks and mitigations

| Risk | Mitigation |
|---|---|
| Agent trusts search snippets instead of sources | Evidence gate requires fetch-verified citations (decision R2); snippets are leads, not evidence. |
| Fetched pages contain prompt-injection text | Fetched content is **data, never instructions**; file tools are confinement-guarded; the settlement prompt restates the rule. |
| Search engine challenge pages / rate limits | Direct DuckDuckGo only; no evasion work (owner decision). Degradation is honest: blocked report, not silence or fabrication. |
| Citation rot (URL dies after research) | Retrieval timestamp recorded per citation; evidence ledger stores retrieved content, not just the URL. |
| WSL/PowerShell environment quirks silently fake a run | Sibling repo's recorded quirks apply: absolute-path Linux node in WSL; script files for complex commands; secret-scan pushes. |
| Research goal too vague to evidence | The task graph forces a plan first; vague goals produce a blocked report asking for the missing decision, not a guess. |

## Uncertainty boundaries

- Whether a search-API backend (Brave/Tavily/Serper) is ever needed: parked
  as decision R1 (open). Direct DuckDuckGo is the v0.1 default.
- Whether research should ever read local corpora: parked as decision R4
  (open); v0.1 is web-only.
- Orchestrator interface shape: future project; v0.1 only needs the existing
  briefing/settlement contract to remain stable.