# Current Node.js LTS Version and Codename

## Question

What is the current Node.js LTS version and its codename, according to official public sources? (Answered as of 2026-12-10/11, based on live fetches of nodejs.org.)

## Findings

1. **Current LTS: Node.js 26, codename "Lithium".** The official Node.js releases page lists the v26 line with codename **Lithium**, status **LTS**, first released May 5, 2026 and last updated Dec 7, 2026. The embedded release data on the same page shows the v26 entry as Active LTS (`isMaintenance: false`) with the latest version **v26.15.0** (released 2026-12-07).

2. **Confirmed by the download page.** The official download page (https://nodejs.org/en/download) defaults to **v26.15.0**, badged **"LTS"**, as the recommended download — corroborating that v26 is the current LTS line.

3. **Other supported LTS lines.** The official releases table also shows two Maintenance LTS lines: **Node.js 24 ("Krypton")** (latest v24.24.0) and **Node.js 22 ("Jod")** (latest v22.24.0), both last updated Dec 7, 2026. Older lines (v25, v23, v20, etc.) are marked EOL, and v27 is in Alpha (v27.0.0-alpha.0.3.0) with no codename yet.

4. **Interpretation.** "Current LTS version" most naturally means the latest Active LTS major line: **Node.js 26 (v26.15.0 at time of writing), codename Lithium**. If the question instead means the newest LTS patch of the newest LTS line, the answer is still v26.15.0 / Lithium.

**Bottom line:** As of December 2026, the current Node.js LTS is **v26.15.0 (Node.js 26), codename "Lithium"**.

## Citations

- [c1] https://nodejs.org/en/about/previous-releases — official releases table row for v26: `<tr data-label="v26.15.0">…<td data-label="Codename">Lithium</td><td data-label="First released"><time dateTime="2026-05-05…">May 05, 2026</time></td><td data-label="Last updated"><time dateTime="2026-12-07…">Dec 07, 2026</time></td><td data-label="Status">…LTS…` (verified passage, fetched 2026-12-11); same page's embedded release data marks v26 as Active LTS with version 26.15.0, and lists v24 "Krypton" and v22 "Jod" as Maintenance LTS.
- [c1] https://nodejs.org/en/download — download page: `Get Node.js® … <span>v26.15.0</span><span …>LTS</span>` (verified passage, fetched 2026-12-11).

Both pages are the official nodejs.org website; fetch timestamps recorded by the retrieval tool: 2026-12-11T02:24Z.

## Limitations

- **Search provider unavailable:** the configured web-search chain failed (invalid JSON in `search-config.json`, a BOM/encoding error), so no search-engine cross-check was possible. Evidence rests entirely on direct fetches of the official nodejs.org pages, which are the authoritative primary sources for this question.
- The pages are heavily JavaScript-driven; the verified passages were extracted from server-rendered HTML embedded in the pages. Values (e.g., "v26.15.0", "Lithium") appear consistently in both the rendered table and embedded release data.
- LTS status changes over time (new majors reach LTS periodically); this report reflects the state of nodejs.org on 2026-12-11 and should be re-verified if read much later.
