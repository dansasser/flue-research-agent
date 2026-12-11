// Validation: web fetch (decision R2 evidence plumbing).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { fetchPage } from '../src/tools/web-fetch.ts';

test('fetchPage returns digest + timestamp + capped content and reports the fetch', async () => {
	const body = 'page body content';
	const seen: Array<{ url: string; digest: string }> = [];
	const result = await fetchPage('https://example.com/a', {
		fetchImpl: async () => new Response(body, { status: 200, headers: { 'content-type': 'text/plain' } }),
		onFetch: (url, _content, digest) => seen.push({ url, digest }),
	});
	assert.equal(result.digest, createHash('sha256').update(body).digest('hex'));
	assert.equal(result.status, 200);
	assert.equal(result.truncated, false);
	assert.equal(seen.length, 1);
	assert.equal(seen[0].digest, result.digest);
});

test('fetchPage caps oversized content and flags truncation', async () => {
	const big = 'x'.repeat(300_000);
	const result = await fetchPage('https://example.com/big', {
		fetchImpl: async () => new Response(big, { status: 200 }),
	});
	assert.equal(result.truncated, true);
	assert.equal(result.content.length, 200_000);
	assert.equal(result.digest, createHash('sha256').update(result.content).digest('hex'));
});

test('non-ok responses are loud errors', async () => {
	await assert.rejects(
		() =>
			fetchPage('https://example.com/404', {
				fetchImpl: async () => new Response('nope', { status: 404 }),
			}),
		/HTTP 404/,
	);
});