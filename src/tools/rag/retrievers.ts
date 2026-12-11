/**
 * RAG retrieval sources (decision R6): one interface, three adapters.
 *
 *   context7 — curated library docs (live-verified two-step API flow)
 *   github   — repositories + bounded README fetches
 *   memory   — THE SLOT: the local memory store arrives later via the
 *              orchestrator; the adapter speaks HTTP to whatever endpoint
 *              it serves, and skips honestly when none is configured.
 *
 * Every source failure is collected and reported, never swallowed. Sources
 * run in parallel (allSettled); one outage never blocks the others.
 */
import type { RagCandidate, RagSourceKind } from './types.ts';
import type { RagSourceSpec } from './config.ts';

const TIMEOUT_MS = 20_000;
const USER_AGENT =
	'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export interface RetrieveOptions {
	maxCandidates: number;
	fetchImpl?: FetchLike;
	env: Record<string, string | undefined>;
	signal?: AbortSignal;
	/** Per-source caps from config. */
	libraries?: number;
	readmeFetches?: number;
	nowMs?: number;
}

export interface RagRetriever {
	name: string;
	kind: RagSourceKind;
	retrieve(query: string, opts: RetrieveOptions): Promise<RagCandidate[]>;
}

function getFetch(opts: RetrieveOptions): FetchLike {
	return opts.fetchImpl ?? ((u: string, init?: RequestInit) => fetch(u, init));
}

function combinedSignal(opts: RetrieveOptions): AbortSignal {
	const timeout = AbortSignal.timeout(TIMEOUT_MS);
	return opts.signal ? AbortSignal.any([timeout, opts.signal]) : timeout;
}

function credential(spec: RagSourceSpec, opts: RetrieveOptions): string | undefined {
	if (!spec.api_key_env) return undefined;
	return opts.env[spec.api_key_env]?.trim() || undefined;
}

/* ---------------- Context7 adapter ---------------- */

interface Ctx7SearchHit {
	id?: string;
	title?: string;
	description?: string;
	lastUpdateDate?: string;
	stars?: number;
	trustScore?: number;
	verified?: boolean;
	score?: number;
}

/**
 * Two-step flow (probed live 2026-12-11):
 *   1. GET /api/v1/search?query=  -> ranked libraries with trust metadata
 *   2. GET /api/v1/{id}?topic=&tokens=  -> doc snippets for the query topic
 */
export function createContext7Retriever(spec: RagSourceSpec): RagRetriever {
	return {
		name: spec.name,
		kind: 'context7',
		async retrieve(query, opts) {
			const fetchImpl = getFetch(opts);
			const key = credential(spec, opts);
			const headers: Record<string, string> = { 'user-agent': USER_AGENT };
			if (key) headers.authorization = `Bearer ${key}`;

			const searchUrl = `https://context7.com/api/v1/search?query=${encodeURIComponent(query)}`;
			const searchRes = await fetchImpl(searchUrl, { headers, signal: combinedSignal(opts) });
			if (!searchRes.ok) throw new Error(`context7 search: HTTP ${searchRes.status}`);
			const searchDoc = (await searchRes.json()) as { results?: Ctx7SearchHit[] };
			const hits = (searchDoc.results ?? []).filter((h) => typeof h.id === 'string' && h.id.length > 0);
			if (hits.length === 0) return [];

			const libCount = Math.max(1, opts.libraries ?? spec.libraries ?? 3);
			const candidates: RagCandidate[] = [];
			const docFailures: string[] = [];
			let n = 0;
			for (const hit of hits) {
				if (candidates.length >= opts.maxCandidates) break;
				if (n >= libCount) break;
				n++;
				try {
					const topic = query.split(/\s+/).slice(0, 6).join(' ');
					// The library id keeps its leading slash verbatim: the API
					// resolves /api/v1//owner/repo; percent-encoding the slashes
					// 404s (probed live 2026-12-11).
					const docsUrl = `https://context7.com/api/v1/${hit.id}?topic=${encodeURIComponent(topic)}&tokens=2000`;
					const docsRes = await fetchImpl(docsUrl, { headers, signal: combinedSignal(opts) });
					if (!docsRes.ok) {
						docFailures.push(`${hit.id}: HTTP ${docsRes.status}`);
						continue; // one library's docs failing is not a source failure
					}
					const docText = await docsRes.text();
					if (!docText || docText.length < 20) {
						docFailures.push(`${hit.id}: empty/short docs`);
						continue;
					}
					candidates.push({
						id: `ctx7-${n}`,
						source: spec.name,
						sourceKind: 'context7',
						title: `${hit.title ?? hit.id}`,
						url: `https://context7.com${hit.id}`,
						text: docText.slice(0, 8000),
						updatedAt: hit.lastUpdateDate,
						sourceTrust: typeof hit.trustScore === 'number' ? hit.trustScore / 10 : undefined,
						sourceVerified: hit.verified === true,
						metadata: {
							library: String(hit.id),
							stars: hit.stars !== undefined ? String(hit.stars) : '',
						},
					});
				} catch (error) {
					docFailures.push(`${hit.id}: ${(error as Error).message}`);
				}
			}
			// Honesty: if the search worked but EVERY library expansion failed,
			// that is a source failure and gets reported as one — not a silent 0.
			if (candidates.length === 0 && docFailures.length > 0) {
				throw new Error(`context7 docs expansion failed for all ${n} librar${n === 1 ? 'y' : 'ies'} (${docFailures.join('; ')})`);
			}
			return candidates;
		},
	};
}

/* ---------------- GitHub adapter ---------------- */

interface GhRepoHit {
	full_name?: string;
	html_url?: string;
	description?: string;
	stargazers_count?: number;
	updated_at?: string;
}

/**
 * Repository search + bounded README fetches so candidates carry real text
 * to score. Keyless works at GitHub's low unauthenticated limits; a
 * GITHUB_TOKEN (env-named in config) raises them and is never logged.
 */
export function createGithubRetriever(spec: RagSourceSpec): RagRetriever {
	return {
		name: spec.name,
		kind: 'github',
		async retrieve(query, opts) {
			const fetchImpl = getFetch(opts);
			const key = credential(spec, opts);
			const headers: Record<string, string> = {
				'user-agent': USER_AGENT,
				accept: 'application/vnd.github+json',
			};
			if (key) headers.authorization = `Bearer ${key}`;

			const searchUrl = `https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&per_page=5`;
			const searchRes = await fetchImpl(searchUrl, { headers, signal: combinedSignal(opts) });
			if (!searchRes.ok) throw new Error(`github search: HTTP ${searchRes.status}`);
			const searchDoc = (await searchRes.json()) as { items?: GhRepoHit[] };
			const items = (searchDoc.items ?? []).filter((r) => typeof r.full_name === 'string');
			if (items.length === 0) return [];

			const readmeCount = Math.max(0, opts.readmeFetches ?? spec.readme_fetches ?? 2);
			const candidates: RagCandidate[] = [];
			for (let i = 0; i < items.length && candidates.length < opts.maxCandidates; i++) {
				const repo = items[i];
				let text = repo.description ?? '';
				// Bounded README fetch for the top repos: real content to score.
				if (i < readmeCount) {
					try {
						const readmeUrl = `https://api.github.com/repos/${repo.full_name}/readme`;
						const readmeRes = await fetchImpl(readmeUrl, {
							headers: { ...headers, accept: 'application/vnd.github.raw+json' },
							signal: combinedSignal(opts),
						});
						if (readmeRes.ok) {
							const readme = await readmeRes.text();
							if (readme.length > 0) text = `${text}\n${readme}`.trim();
						}
					} catch {
						// README fetch failing is not a source failure
					}
				}
				candidates.push({
					id: `gh-${i}`,
					source: spec.name,
					sourceKind: 'github',
					title: String(repo.full_name),
					url: repo.html_url ?? `https://github.com/${repo.full_name}`,
					text: text.slice(0, 8000),
					updatedAt: repo.updated_at,
					sourceTrust: starsTrustFromCount(repo.stargazers_count),
					metadata: { repo: String(repo.full_name) },
				});
			}
			return candidates;
		},
	};
}

function starsTrustFromCount(stars: number | undefined): number | undefined {
	if (typeof stars !== 'number' || stars < 0) return undefined;
	if (stars === 0) return 0;
	return Math.max(0, Math.min(1, Math.log10(stars + 1) / 4));
}

/* ---------------- Memory adapter (the orchestrator slot) ---------------- */

interface MemoryHit {
	title?: string;
	url?: string;
	text?: string;
	content?: string;
	updated_at?: string;
	trust?: number;
}

/**
 * The slot for the local memory store (owner: arrives later via the
 * orchestrator). Contract: GET {endpoint}?q={query} -> JSON array of hits
 * (or {results: [...]}). With no endpoint configured the source is skipped
 * honestly with a named reason — never faked, never guessed.
 */
export function createMemoryRetriever(spec: RagSourceSpec): RagRetriever {
	return {
		name: spec.name,
		kind: 'memory',
		async retrieve(query, opts) {
			const endpoint = spec.endpoint?.trim();
			if (!endpoint) {
				throw new Error(
					'memory source not configured (no endpoint; the orchestrator supplies the local memory store later)',
				);
			}
			const fetchImpl = getFetch(opts);
			const key = credential(spec, opts);
			const headers: Record<string, string> = { 'user-agent': USER_AGENT };
			if (key) headers.authorization = `Bearer ${key}`;
			const url = `${endpoint}${endpoint.includes('?') ? '&' : '?'}q=${encodeURIComponent(query)}`;
			const res = await fetchImpl(url, { headers, signal: combinedSignal(opts) });
			if (!res.ok) throw new Error(`memory: HTTP ${res.status}`);
			const doc = (await res.json()) as unknown;
			const hits: MemoryHit[] = Array.isArray(doc)
				? (doc as MemoryHit[])
				: ((doc as { results?: MemoryHit[] }).results ?? []);
			const candidates: RagCandidate[] = [];
			for (let i = 0; i < hits.length && candidates.length < opts.maxCandidates; i++) {
				const h = hits[i];
				const text = h.text ?? h.content ?? '';
				if (!text) continue;
				candidates.push({
					id: `mem-${i}`,
					source: spec.name,
					sourceKind: 'memory',
					title: h.title ?? `memory/${i}`,
					url: h.url ?? '',
					text: text.slice(0, 8000),
					updatedAt: h.updated_at,
					sourceTrust: typeof h.trust === 'number' ? h.trust : undefined,
				});
			}
			return candidates;
		},
	};
}

/* ---------------- Generic HTTP JSON adapter (any future source) -------- */

/**
 * Escape hatch for sources that speak simple JSON search: GET
 * {endpoint}?q= -> [{title,url,text|snippet|content}]. New RAG sources can
 * be configured without code changes when they fit this shape.
 */
export function createHttpRetriever(spec: RagSourceSpec): RagRetriever {
	return {
		name: spec.name,
		kind: 'http',
		async retrieve(query, opts) {
			if (!spec.endpoint) throw new Error('http source requires endpoint');
			const fetchImpl = getFetch(opts);
			const key = credential(spec, opts);
			const headers: Record<string, string> = { 'user-agent': USER_AGENT };
			if (key) headers.authorization = `Bearer ${key}`;
			const url = `${spec.endpoint}${spec.endpoint.includes('?') ? '&' : '?'}q=${encodeURIComponent(query)}`;
			const res = await fetchImpl(url, { headers, signal: combinedSignal(opts) });
			if (!res.ok) throw new Error(`http: HTTP ${res.status}`);
			const doc = (await res.json()) as unknown;
			const list = Array.isArray(doc) ? doc : ((doc as { results?: unknown[] }).results ?? []);
			const candidates: RagCandidate[] = [];
			for (const item of list as Array<Record<string, unknown>>) {
				if (candidates.length >= opts.maxCandidates) break;
				const text = typeof item.text === 'string' ? item.text
					: typeof item.snippet === 'string' ? item.snippet
					: typeof item.content === 'string' ? item.content : '';
				if (!text) continue;
				candidates.push({
					id: `http-${candidates.length}`,
					source: spec.name,
					sourceKind: 'http',
					title: typeof item.title === 'string' ? item.title : '',
					url: typeof item.url === 'string' ? item.url : (typeof item.link === 'string' ? item.link : ''),
					text: text.slice(0, 8000),
					updatedAt: typeof item.updated_at === 'string' ? item.updated_at : undefined,
				});
			}
			return candidates;
		},
	};
}

export function createRetriever(spec: RagSourceSpec): RagRetriever {
	switch (spec.kind) {
		case 'context7':
			return createContext7Retriever(spec);
		case 'github':
			return createGithubRetriever(spec);
		case 'memory':
			return createMemoryRetriever(spec);
		case 'http':
			return createHttpRetriever(spec);
	}
}