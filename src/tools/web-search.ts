/**
 * Provider-chain web search (decisions R1/R5, resolved 2026-12-10/11).
 *
 * The agent ships no chosen provider: the operator's config file (provider-
 * config.ts) defines a primary + fallback chain, and this tool walks it. The
 * DuckDuckGo adapter is the proven direct-call logic ported from the sibling
 * coding agent (lite endpoint primary, html fallback, challenge detection,
 * honest failure reporting). Tavily is the recommended default primary
 * (free tier, no card, LLM-shaped results). 'http' is a generic JSON search
 * endpoint for anything else the operator configures.
 *
 * Search results are LEADS, not evidence (decision R2): citations require a
 * fetch-verified passage from the evidence ledger. This tool says so in its
 * reminder on every response.
 */
import { defineTool } from '@flue/runtime';
import * as v from 'valibot';
import { providerChain, loadSearchConfig, defaultConfigPath } from './provider-config.ts';
import type { ResolvedProvider } from './provider-config.ts';

export interface SearchResult {
	title: string;
	url: string;
	snippet: string;
}

const MAX_RESULTS = 5;
const RESULT_CAP = 3_000;
const FETCH_TIMEOUT_MS = 30_000;
const USER_AGENT =
	'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

/* ---------------- DuckDuckGo adapter (ported from sibling, proven) --------- */

function decodeEntities(s: string): string {
	return s
		.replace(/&amp;/g, '&')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&#x27;/g, "'")
		.replace(/&#(\d+);/g, (_, d: string) => String.fromCharCode(Number(d)))
		.replace(/&nbsp;/g, ' ');
}

function stripTags(s: string): string {
	return decodeEntities(s.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim();
}

function unwrapDdgUrl(href: string): string {
	const absolute = href.startsWith('//') ? `https:${href}` : href;
	try {
		const u = new URL(absolute, 'https://duckduckgo.com');
		if (u.hostname.endsWith('duckduckgo.com') && u.pathname.startsWith('/l/')) {
			const uddg = u.searchParams.get('uddg');
			if (uddg) return decodeURIComponent(uddg);
		}
		return absolute;
	} catch {
		return absolute;
	}
}

function* anchors(html: string): Generator<[string, string]> {
	for (const m of html.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/g)) {
		const full = m[0];
		const close = full.lastIndexOf('</a>');
		const openTag = full.slice(0, full.indexOf('>') + 1);
		yield [openTag, full.slice(openTag.length, close)];
	}
}

function isAdOrInternal(href: string): boolean {
	return (
		href.includes('duckduckgo.com/y.js') ||
		href.includes('duckduckgo.com/subs') ||
		href.includes('/ads/') ||
		href.includes('ad_domain')
	);
}

function parseLiteResults(html: string): SearchResult[] {
	const links: Array<{ url: string; title: string }> = [];
	const snippets: string[] = [];
	for (const [openTag, inner] of anchors(html)) {
		const hrefMatch = openTag.match(/href="([^"]+)"/);
		if (!hrefMatch) continue;
		const href = hrefMatch[1];
		if (isAdOrInternal(href) && !href.includes('/l/?uddg=')) continue;
		const title = stripTags(inner);
		if (!title) continue;
		const url = unwrapDdgUrl(href);
		if (!url || url.includes('duckduckgo.com/l/')) continue;
		links.push({ url, title });
	}
	for (const m of html.matchAll(/<td[^>]*class="result-snippet"[^>]*>([\s\S]*?)<\/td>/g)) {
		snippets.push(stripTags(m[1]));
	}
	const results: SearchResult[] = [];
	for (let i = 0; i < links.length && results.length < MAX_RESULTS; i++) {
		results.push({ title: links[i].title, url: links[i].url, snippet: snippets[i] ?? '' });
	}
	return results;
}

function parseHtmlResults(html: string): SearchResult[] {
	const results: SearchResult[] = [];
	const tags = [...anchors(html)];
	for (let i = 0; i < tags.length && results.length < MAX_RESULTS; i++) {
		const [openTag, inner] = tags[i];
		if (!/class="result__a"/.test(openTag)) continue;
		const hrefMatch = openTag.match(/href="([^"]+)"/);
		if (!hrefMatch) continue;
		const title = stripTags(inner);
		const url = unwrapDdgUrl(hrefMatch[1]);
		if (!title || !url) continue;
		let snippet = '';
		for (let j = i + 1; j < tags.length; j++) {
			const [nextOpen, nextInner] = tags[j];
			if (!/class="result__snippet"/.test(nextOpen)) continue;
			snippet = stripTags(nextInner);
			break;
		}
		results.push({ title, url, snippet });
	}
	return results;
}

const DDG_ENDPOINTS = [
	{ name: 'ddg-lite', url: 'https://lite.duckduckgo.com/lite/', parse: parseLiteResults },
	{ name: 'ddg-html', url: 'https://html.duckduckgo.com/html/', parse: parseHtmlResults },
];

function isChallengePage(html: string): boolean {
	return /anomaly|challenge-form|captcha|discontinued/i.test(html);
}

async function searchDuckDuckGo(query: string, fetchImpl: FetchLike, signal?: AbortSignal): Promise<SearchResult[]> {
	const failures: string[] = [];
	for (const endpoint of DDG_ENDPOINTS) {
		try {
			const timeout = AbortSignal.timeout(FETCH_TIMEOUT_MS);
			const combined = signal ? AbortSignal.any([timeout, signal]) : timeout;
			const response = await fetchImpl(`${endpoint.url}?q=${encodeURIComponent(query)}`, {
				headers: { 'user-agent': USER_AGENT, 'accept-language': 'en-US,en;q=0.9' },
				signal: combined,
			});
			if (response.status === 202 || response.status === 403 || response.status === 429) {
				failures.push(`${endpoint.name}: HTTP ${response.status} (rate-limited/challenge)`);
				continue;
			}
			if (!response.ok) {
				failures.push(`${endpoint.name}: HTTP ${response.status}`);
				continue;
			}
			const html = await response.text();
			if (isChallengePage(html)) {
				failures.push(`${endpoint.name}: challenge page`);
				continue;
			}
			const results = endpoint.parse(html);
			if (results.length > 0) return results;
			failures.push(`${endpoint.name}: no parseable results`);
		} catch (error) {
			if ((error as Error)?.name === 'AbortError' && signal?.aborted) throw error;
			failures.push(`${endpoint.name}: ${(error as Error).message}`);
		}
	}
	throw new Error(`duckduckgo: nothing usable (${failures.join('; ')})`);
}

/* ---------------- Tavily adapter (recommended default primary) ------------ */

async function searchTavily(
	query: string,
	apiKey: string,
	fetchImpl: FetchLike,
	signal?: AbortSignal,
): Promise<SearchResult[]> {
	const timeout = AbortSignal.timeout(FETCH_TIMEOUT_MS);
	const combined = signal ? AbortSignal.any([timeout, signal]) : timeout;
	const response = await fetchImpl('https://api.tavily.com/search', {
		method: 'POST',
		headers: {
			authorization: `Bearer ${apiKey}`,
			'content-type': 'application/json',
		},
		body: JSON.stringify({ query, max_results: MAX_RESULTS, search_depth: 'basic' }),
		signal: combined,
	});
	if (!response.ok) {
		throw new Error(`tavily: HTTP ${response.status}`);
	}
	const doc = (await response.json()) as { results?: Array<{ title?: string; url?: string; content?: string }> };
	const results = (doc.results ?? [])
		.filter((r) => typeof r.url === 'string' && r.url.length > 0)
		.slice(0, MAX_RESULTS)
		.map((r) => ({ title: r.title ?? '', url: r.url as string, snippet: r.content ?? '' }));
	if (results.length === 0) throw new Error('tavily: no results');
	return results;
}

/* ---------------- Generic HTTP JSON adapter ------------------------------- */

async function searchHttp(
	query: string,
	baseUrl: string,
	apiKey: string | null,
	fetchImpl: FetchLike,
	signal?: AbortSignal,
): Promise<SearchResult[]> {
	const url = `${baseUrl}${baseUrl.includes('?') ? '&' : '?'}q=${encodeURIComponent(query)}`;
	const headers: Record<string, string> = { 'user-agent': USER_AGENT };
	if (apiKey) headers.authorization = `Bearer ${apiKey}`;
	const timeout = AbortSignal.timeout(FETCH_TIMEOUT_MS);
	const combined = signal ? AbortSignal.any([timeout, signal]) : timeout;
	const response = await fetchImpl(url, { headers, signal: combined });
	if (!response.ok) throw new Error(`http: HTTP ${response.status}`);
	const doc = (await response.json()) as unknown;
	const list = Array.isArray(doc) ? doc : ((doc as { results?: unknown[] }).results ?? []);
	const results: SearchResult[] = [];
	for (const item of list as Array<Record<string, unknown>>) {
		if (results.length >= MAX_RESULTS) break;
		const u = item.url ?? item.link;
		if (typeof u !== 'string' || !u) continue;
		results.push({
			title: typeof item.title === 'string' ? item.title : '',
			url: u,
			snippet: typeof item.snippet === 'string' ? item.snippet : (typeof item.content === 'string' ? item.content : ''),
		});
	}
	if (results.length === 0) throw new Error('http: no parseable results');
	return results;
}

/* ---------------- Chain walk ---------------------------------------------- */

function bound(text: string): string {
	if (text.length <= RESULT_CAP) return text;
	return `${text.slice(0, RESULT_CAP)}\n... [truncated]`;
}

export interface SearchChainOptions {
	fetchImpl?: FetchLike;
	configPath?: string;
	env?: Record<string, string | undefined>;
	setSearches: (value: number | ((previous: number) => number)) => void;
	maxSearches: number;
}

/**
 * Walk the configured provider chain; first success wins. Unusable providers
 * (missing credential etc.) and failures are collected so the error the agent
 * sees names every backend that failed and why — honest, never silent.
 */
export async function runSearchChain(
	query: string,
	options: SearchChainOptions,
	signal?: AbortSignal,
): Promise<{ results: SearchResult[]; servedBy: string; skipped: string[] }> {
	const fetchImpl = options.fetchImpl ?? ((u: string, init?: RequestInit) => fetch(u, init));
	const loaded = loadSearchConfig(options.configPath ?? defaultConfigPath());
	if (loaded.error) throw new Error(`search config invalid: ${loaded.error}`);
	if (!loaded.config) {
		throw new Error(
			'no search providers configured (search-config.json absent or empty). ' +
				'The operator configures providers; the agent ships none. Report this honestly or ask the operator to configure a provider.',
		);
	}
	const chain = providerChain(loaded.config, options.env ?? process.env);
	const skipped: string[] = [];
	const failures: string[] = [];
	for (const provider of chain) {
		if (provider.unusableReason) {
			skipped.push(`${provider.spec.kind}: ${provider.unusableReason}`);
			continue;
		}
		try {
			let results: SearchResult[];
			if (provider.spec.kind === 'duckduckgo') {
				results = await searchDuckDuckGo(query, fetchImpl, signal);
			} else if (provider.spec.kind === 'tavily') {
				results = await searchTavily(query, provider.apiKey as string, fetchImpl, signal);
			} else {
				results = await searchHttp(query, provider.spec.base_url as string, provider.apiKey, fetchImpl, signal);
			}
			return { results, servedBy: provider.spec.kind, skipped };
		} catch (error) {
			if ((error as Error)?.name === 'AbortError' && signal?.aborted) throw error;
			failures.push(`${provider.spec.kind}: ${(error as Error).message}`);
		}
	}
	throw new Error(
		`search chain exhausted (${failures.join('; ')})${skipped.length ? `; skipped: ${skipped.join('; ')}` : ''}. ` +
			'Wait a moment, try a more specific query, or report_blocked if search is essential.',
	);
}

export interface WebSearchToolOptions {
	setSearches: (value: number | ((previous: number) => number)) => void;
	maxSearches: number;
	fetchImpl?: FetchLike;
	configPath?: string;
	env?: Record<string, string | undefined>;
}

export function createWebSearchTool(options: WebSearchToolOptions) {
	return defineTool({
		name: 'web_search',
		description:
			'Search the public web through the operator-configured provider chain (primary + fallbacks). Returns up to 5 results with title, URL, and snippet. Results are LEADS, not evidence: to cite a source you must fetch it and record a verified passage in the evidence ledger. Use ONLY for public information — never put private file contents, credentials, or anything secret from the workspace into the query. Cite only URLs the search actually returned. Limited searches per session.',
		input: v.object({
			query: v.pipe(
				v.string(),
				v.minLength(3, 'Query must be at least 3 characters.'),
				v.maxLength(300, 'Query must be at most 300 characters.'),
			),
		}),
		timeoutMs: FETCH_TIMEOUT_MS * 2 + 10_000,
		async run({ data, signal }) {
			let allowed = false;
			options.setSearches((previous) => {
				if (previous < options.maxSearches) {
					allowed = true;
					return previous + 1;
				}
				return previous;
			});
			if (!allowed) {
				throw new Error(
					`web_search budget exhausted (${options.maxSearches} searches per session). Use the results you already have or report_blocked if more research is essential.`,
				);
			}
			const { results, servedBy, skipped } = await runSearchChain(data.query, options, signal);
			return {
				output: {
					query: data.query,
					servedBy,
					results: results.map(({ title, url, snippet }) => ({
						title: bound(title),
						url,
						snippet: bound(snippet),
					})),
					reminder:
						'Results are leads, not evidence. To cite a source: fetch it (web_fetch), then record a verified passage in the evidence ledger. Do not add or guess URLs.',
				},
			};
		},
	});
}

export type { ResolvedProvider };