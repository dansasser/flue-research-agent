// Validation: RAG retrievers + workflow orchestration (decision R6).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createContext7Retriever, createGithubRetriever, createMemoryRetriever, createHttpRetriever } from '../src/tools/rag/retrievers.ts';
import { runRagQuery } from '../src/tools/rag/rag-search.ts';
import { validateRagConfig } from '../src/tools/rag/config.ts';
import type { RagSourceSpec } from '../src/tools/rag/config.ts';

const NOW = Date.parse('2026-12-11T00:00:00Z');

function spec(overrides: Partial<RagSourceSpec> = {}): RagSourceSpec {
	return { name: 'test', kind: 'context7', enabled: true, ...overrides };
}

const RETRIEVE_OPTS = { maxCandidates: 10, env: {} as Record<string, string | undefined>, nowMs: NOW };

/* ---------------- Context7 ---------------- */

test('context7 two-step flow produces scored candidates with trust metadata', async () => {
	const calls: string[] = [];
	const fetchImpl = async (url: string) => {
		calls.push(url);
		if (url.includes('/api/v1/search?')) {
			return new Response(
				JSON.stringify({
					results: [
						{ id: '/honojs/hono', title: 'Hono', trustScore: 9.1, verified: true, lastUpdateDate: '2026-12-06T00:00:00Z', score: 800 },
						{ id: '/other/thing', title: 'Other', trustScore: 5, score: 100 },
					],
				}),
				{ status: 200 },
			);
		}
		return new Response('Hono routing middleware documentation content here.', { status: 200 });
	};
	const retriever = createContext7Retriever(spec({ libraries: 1 }));
	const candidates = await retriever.retrieve('hono routing', { ...RETRIEVE_OPTS, fetchImpl });
	assert.equal(candidates.length, 1, 'libraries cap respected');
	assert.equal(candidates[0].sourceKind, 'context7');
	assert.ok(Math.abs((candidates[0].sourceTrust ?? 0) - 0.91) < 1e-9, 'trustScore normalized /10');
	assert.equal(candidates[0].sourceVerified, true);
	assert.equal(candidates[0].updatedAt, '2026-12-06T00:00:00Z');
	assert.ok(calls.some((u) => u.includes('/api/v1//honojs/hono')), 'library id keeps its leading slash raw (encoded %2F 404s — probed live)');
});

test('context7 search failure is a loud source error', async () => {
	const fetchImpl = async () => new Response('', { status: 500 });
	const retriever = createContext7Retriever(spec());
	await assert.rejects(() => retriever.retrieve('q', { ...RETRIEVE_OPTS, fetchImpl }), /HTTP 500/);
});

test('context7 search OK but ALL doc expansions failed is a loud source error, not a silent 0', async () => {
	const fetchImpl = async (url: string) => {
		if (url.includes('/api/v1/search?')) {
			return new Response(JSON.stringify({ results: [{ id: '/a/b', title: 'AB', trustScore: 8 }] }), { status: 200 });
		}
		return new Response('', { status: 404 });
	};
	const retriever = createContext7Retriever(spec({ libraries: 1 }));
	await assert.rejects(
		() => retriever.retrieve('q', { ...RETRIEVE_OPTS, fetchImpl }),
		/docs expansion failed/,
	);
});

/* ---------------- GitHub ---------------- */

test('github search + bounded README fetches produce text-bearing candidates', async () => {
	const readmeCalls: string[] = [];
	const fetchImpl = async (url: string) => {
		if (url.includes('/search/repositories')) {
			return new Response(
				JSON.stringify({
					items: [
						{ full_name: 'honojs/hono', html_url: 'https://github.com/honojs/hono', description: 'Web framework', stargazers_count: 20000, updated_at: '2026-12-06T00:00:00Z' },
						{ full_name: 'someone/small', html_url: 'https://github.com/someone/small', description: 'small thing', stargazers_count: 3, updated_at: '2025-01-01T00:00:00Z' },
					],
				}),
				{ status: 200 },
			);
		}
		readmeCalls.push(url);
		return new Response('# Hono\nRouting middleware documentation.', { status: 200 });
	};
	const retriever = createGithubRetriever(spec({ kind: 'github', readme_fetches: 1 }));
	const candidates = await retriever.retrieve('hono', { ...RETRIEVE_OPTS, fetchImpl });
	assert.equal(candidates.length, 2);
	assert.equal(readmeCalls.length, 1, 'only the top repo gets a README fetch');
	assert.ok(candidates[0].text.includes('Routing middleware documentation'));
	assert.ok((candidates[0].sourceTrust ?? 0) > (candidates[1].sourceTrust ?? 0), 'stars modulate trust');
});

/* ---------------- Memory slot ---------------- */

test('memory slot without endpoint is skipped honestly with a named reason', async () => {
	const retriever = createMemoryRetriever(spec({ kind: 'memory', enabled: true }));
	await assert.rejects(
		() => retriever.retrieve('q', { ...RETRIEVE_OPTS, fetchImpl: async () => new Response('') }),
		/not configured/,
	);
});

test('memory slot speaks HTTP to the orchestrator endpoint when configured', async () => {
	const fetchImpl = async (url: string) => {
		assert.ok(url.startsWith('http://memory.local/search'));
		return new Response(
			JSON.stringify({ results: [{ title: 'Prior decision', text: 'We chose option B for X.', updated_at: '2026-11-01T00:00:00Z', trust: 0.8 }] }),
			{ status: 200 },
		);
	};
	const retriever = createMemoryRetriever(spec({ kind: 'memory', endpoint: 'http://memory.local/search' }));
	const candidates = await retriever.retrieve('option B', { ...RETRIEVE_OPTS, fetchImpl });
	assert.equal(candidates.length, 1);
	assert.equal(candidates[0].sourceKind, 'memory');
	assert.equal(candidates[0].sourceTrust, 0.8);
});

/* ---------------- HTTP adapter ---------------- */

test('generic http adapter parses results-shaped JSON', async () => {
	const fetchImpl = async () =>
		new Response(JSON.stringify({ results: [{ title: 'T', url: 'https://e.com', snippet: 'some text' }] }), { status: 200 });
	const retriever = createHttpRetriever(spec({ kind: 'http', endpoint: 'https://search.example.com/v1' }));
	const candidates = await retriever.retrieve('q', { ...RETRIEVE_OPTS, fetchImpl });
	assert.equal(candidates.length, 1);
	assert.equal(candidates[0].text, 'some text');
});

/* ---------------- Workflow orchestration ---------------- */

function cfg(doc: unknown) {
	const { config, error } = validateRagConfig(doc);
	assert.equal(error, null);
	return config!;
}

test('runRagQuery collects candidates from parallel sources and scores them together', async () => {
	const fetchImpl = async (url: string) => {
		if (url.includes('context7.com/api/v1/search')) {
			return new Response(JSON.stringify({ results: [{ id: '/honojs/hono', title: 'Hono', trustScore: 9, verified: true, lastUpdateDate: '2026-12-01T00:00:00Z' }] }), { status: 200 });
		}
		if (url.includes('context7.com/api/v1/')) return new Response('hono routing middleware docs content', { status: 200 });
		if (url.includes('api.github.com/search/repositories')) {
			return new Response(JSON.stringify({ items: [{ full_name: 'honojs/hono', html_url: 'https://github.com/honojs/hono', description: 'hono routing', stargazers_count: 20000, updated_at: '2026-12-01T00:00:00Z' }] }), { status: 200 });
		}
		throw new Error(`unexpected ${url}`);
	};
	const config = cfg({
		sources: [
			{ name: 'c7', kind: 'context7', libraries: 1 },
			{ name: 'gh', kind: 'github', readme_fetches: 0 },
		],
		scoring: { minScore: 0.1 },
	});
	const result = await runRagQuery('hono routing middleware', config, { fetchImpl, nowMs: NOW });
	assert.equal(result.empty, false);
	assert.ok(result.selected.length >= 1);
	const sourcesWithCandidates = result.sources.filter((s) => s.candidateCount > 0);
	assert.equal(sourcesWithCandidates.length, 2, 'both sources contributed');
	for (const c of result.selected) {
		assert.ok(c.scores.composite >= 0.1);
		assert.ok(c.scores.mmrScore !== undefined);
	}
});

test('a failing source is reported, not swallowed, and does not block others', async () => {
	const fetchImpl = async (url: string) => {
		if (url.includes('context7.com')) return new Response('', { status: 500 });
		if (url.includes('api.github.com/search/repositories')) {
			return new Response(JSON.stringify({ items: [] }), { status: 200 });
		}
		throw new Error('unexpected');
	};
	const config = cfg({ sources: [{ name: 'c7', kind: 'context7' }, { name: 'gh', kind: 'github' }], scoring: { minScore: 0.05 } });
	const result = await runRagQuery('hono', config, { fetchImpl, nowMs: NOW });
	const c7 = result.sources.find((s) => s.source === 'c7');
	assert.ok(c7?.error, 'context7 failure reported');
	assert.match(c7?.error ?? '', /HTTP 500/);
	const gh = result.sources.find((s) => s.source === 'gh');
	assert.equal(gh?.error, null, 'github ran fine despite the other outage');
	assert.equal(gh?.candidateCount, 0);
});

test('disabled sources are reported with a reason', async () => {
	const config = cfg({ sources: [{ name: 'mem', kind: 'memory', enabled: false }] });
	const result = await runRagQuery('q', config, { fetchImpl: async () => { throw new Error('should not be called'); }, nowMs: NOW });
	assert.equal(result.empty, true);
	assert.equal(result.sources[0].skippedReason, 'source disabled in config');
});

test('memory slot without endpoint surfaces its honest reason through the workflow', async () => {
	const config = cfg({ sources: [{ name: 'mem', kind: 'memory', enabled: true }] });
	const result = await runRagQuery('q', config, { fetchImpl: async () => { throw new Error('should not be called'); }, nowMs: NOW });
	assert.equal(result.empty, true);
	assert.match(result.sources[0].error ?? '', /not configured/);
});

test('everything below threshold yields an honest empty result', async () => {
	const fetchImpl = async (url: string) => {
		if (url.includes('context7.com/api/v1/search')) {
			return new Response(JSON.stringify({ results: [{ id: '/a/b', title: 'Unrelated', trustScore: 2 }] }), { status: 200 });
		}
		return new Response('cooking pasta recipes', { status: 200 });
	};
	const config = cfg({ sources: [{ name: 'c7', kind: 'context7', libraries: 1 }], scoring: { minScore: 0.9 } });
	const result = await runRagQuery('quantum chromodynamics lattice', config, { fetchImpl, nowMs: NOW });
	assert.equal(result.empty, true);
	assert.equal(result.selected.length, 0);
	assert.ok(result.dropped.length >= 1);
});