# Latest Stable Release of the Hono Web Framework

## Question

What is the current latest stable release version of the Hono web framework, verified against official public web sources?

## Findings

**Answer: Hono v5.0.1** is the latest stable release (verified 2026-12-11).

1. **Latest release: v5.0.1.** The official GitHub releases page for the `honojs/hono` repository lists **v5.0.1** at the top of the release list and carries the green **"Latest"** badge linking to `/honojs/hono/releases/latest` — GitHub's own designation of the newest stable release.

2. **Release date and author.** The v5.0.1 release was published on **December 10, 2026** (relative-time stamp `2026-12-10T07:18:06Z`) by **yusukebe**, the creator/maintainer of Hono. It is a patch release over v5.0.0, primarily containing router, JSX, and middleware fixes (e.g., rejecting unsupported route shapes with `UnsupportedPathError`, fixing regex-parameter matching in the LinearRouter).

3. **Context: the v5 major line.** The preceding **v5.0.0** was released on **December 8, 2026** ("Hono v5.0.0 is now available! Smaller, and the first agent-first Hono"). It is a major release: the `hono` package is now ESM-only, runtime adapters moved to separate `@hono/*` packages, and the package is roughly half the size of v4. The official docs site hono.dev includes a "Migrating to v5" guide, corroborating that v5 is the current major version line.

4. **Search trail.** A web search for "Hono web framework latest stable release version" returned the npm package page, the GitHub releases page, and hono.dev as leads. The GitHub releases page (fetched and verified) is the authoritative source for the version; the hono.dev docs corroborate the v5 line. (The npmjs.com page returned HTTP 403 to the fetcher, so it could not be directly verified.)

## Citations

- **[c1, c2]** https://github.com/honojs/hono/releases — official GitHub releases page for honojs/hono (fetched 2026-12-11). Shows the release entry `v5.0.1` with the "Latest" label linking to `/honojs/hono/releases/latest`, published by yusukebe with datetime `2026-12-10T07:18:06Z`; the v5.0.0 entry states "Hono v5.0.0 is now available! Smaller, and the first agent-first Hono" and describes the ESM-only, ~half-size major release (released 08 Dec).
- **[c3]** https://hono.dev/docs/api/routing — official Hono documentation site (fetched 2026-12-11). Sidebar includes a "Migrating to v5" guide, confirming v5 as the current major version.

## Limitations

- The npmjs.com package page for `hono` returned **HTTP 403** to the automated fetcher, so the npm registry listing was not directly verified; the version was instead confirmed via the project's official GitHub releases page and official documentation site, both of which are primary official sources.
- The hono.dev pages do not display the exact patch version number; the precise version (5.0.1) rests on the official GitHub releases page, which is the project's canonical release source.
- "Latest" here means the newest non-prerelease release as designated by GitHub on 2026-12-11 (UTC); the search result snippet referencing an older npm version URL (`v/1.2.1`) reflects stale search-index data, not the current release.
- One web search was used (DuckDuckGo provider); no RAG sources were consulted since the question concerns a fast-moving live version number best taken from the official release page.
