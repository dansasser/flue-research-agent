// Validation: provider-chain search (decisions R1/R5).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { runSearchChain } from '../src/tools/web-search.ts';

const DDG_LITE_HTML = `
<html><body>
<table>
<tr><td><a rel="nofollow" href="https://example.com/one">First result</a></td>
<td class="result-snippet">snippet one</td></tr>
<tr><td><a rel="nofollow" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.com%2Ftwo&rut=abc">Second result</a></td>
<td class="result-snippet">snippet two</td></tr>
</table>
</body></html>`;

function tmpConfig(doc: unknown): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ws-'));
	const file = path.join(dir, 'search-config.json');
	fs.writeFileSync(file, JSON.stringify(doc));
	return file;
}

const TAVILY_CONFIG = {
	providers: {
		primary: { kind: 'tavily', api_key_env: 'TAVILY_API_KEY' },
		fallbacks: [{ kind: 'duckduckgo' }],
	},
};

function jsonResponse(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

test('tavily primary serves when configured and healthy', async () => {
	const calls: string[] = [];
	const fetchImpl = async (url: string) => {
		calls.push(url);
		if (url.startsWith('https://api.tavily.com/search')) {
			return jsonResponse({ results: [{ title: 'T', url: 'https://example.com/t', content: 'c' }] });
		}
		throw new Error(`unexpected url ${url}`);
	};
	const out = await runSearchChain('q', {
		configPath: tmpConfig(TAVILY_CONFIG),
		env: { TAVILY_API_KEY: 'k' },
		fetchImpl,
		setSearches: () => {},
		maxSearches: 5,
	});
	assert.equal(out.servedBy, 'tavily');
	assert.equal(out.results.length, 1);
	assert.equal(out.results[0].url, 'https://example.com/t');
});

test('falls through to the duckduckgo fallback when the primary is rate-limited', async () => {
	const fetchImpl = async (url: string) => {
		if (url.startsWith('https://api.tavily.com/search')) return new Response('', { status: 429 });
		if (url.startsWith('https://lite.duckduckgo.com/lite/')) {
			return new Response(DDG_LITE_HTML, { status: 200, headers: { 'content-type': 'text/html' } });
		}
		throw new Error(`unexpected url ${url}`);
	};
	const out = await runSearchChain('q', {
		configPath: tmpConfig(TAVILY_CONFIG),
		env: { TAVILY_API_KEY: 'k' },
		fetchImpl,
		setSearches: () => {},
		maxSearches: 5,
	});
	assert.equal(out.servedBy, 'duckduckgo');
	assert.equal(out.results.length, 2);
	assert.equal(out.results[1].url, 'https://example.com/two', 'ddg redirect links are unwrapped');
});

test('unusable providers are skipped with a named reason, not silently', async () => {
	const fetchImpl = async (url: string) => {
		if (url.startsWith('https://lite.duckduckgo.com/lite/')) {
			return new Response(DDG_LITE_HTML, { status: 200, headers: { 'content-type': 'text/html' } });
		}
		throw new Error(`unexpected url ${url}`);
	};
	const out = await runSearchChain('q', {
		configPath: tmpConfig(TAVILY_CONFIG),
		env: {}, // no TAVILY_API_KEY -> primary unusable
		fetchImpl,
		setSearches: () => {},
		maxSearches: 5,
	});
	assert.equal(out.servedBy, 'duckduckgo');
	assert.equal(out.skipped.length, 1);
	assert.match(out.skipped[0], /TAVILY_API_KEY/);
});

test('exhausted chain reports every failure honestly', async () => {
	const fetchImpl = async (url: string) => {
		if (url.startsWith('https://api.tavily.com/search')) return new Response('', { status: 429 });
		if (url.startsWith('https://lite.duckduckgo.com/lite/')) return new Response('', { status: 202 });
		if (url.startsWith('https://html.duckduckgo.com/html/')) return new Response('', { status: 429 });
		throw new Error(`unexpected url ${url}`);
	};
	await assert.rejects(
		() =>
			runSearchChain('q', {
				configPath: tmpConfig(TAVILY_CONFIG),
				env: { TAVILY_API_KEY: 'k' },
				fetchImpl,
				setSearches: () => {},
				maxSearches: 5,
			}),
		/tavily: HTTP 429/,
	);
});

test('no config means disabled with an honest message', async () => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ws-'));
	await assert.rejects(
		() =>
			runSearchChain('q', {
				configPath: path.join(dir, 'absent.json'),
				env: {},
				fetchImpl: async () => {
					throw new Error('should not be called');
				},
				setSearches: () => {},
				maxSearches: 5,
			}),
		/no search providers configured/,
	);
});

test('invalid config fails loudly before any network call', async () => {
	await assert.rejects(
		() =>
			runSearchChain('q', {
				configPath: tmpConfig({ providers: { primary: { kind: 'nope' } } }),
				env: {},
				fetchImpl: async () => {
					throw new Error('should not be called');
				},
				setSearches: () => {},
				maxSearches: 5,
			}),
		/search config invalid/,
	);
});

test('ddg challenge page is detected, not parsed as empty results', async () => {
	const fetchImpl = async (url: string) => {
		if (url.startsWith('https://lite.duckduckgo.com/lite/')) {
			return new Response('<html><form class="challenge-form">anomaly detected</form></html>', {
				status: 200,
				headers: { 'content-type': 'text/html' },
			});
		}
		if (url.startsWith('https://html.duckduckgo.com/html/')) {
			return new Response('<html><form class="challenge-form">captcha</form></html>', {
				status: 200,
				headers: { 'content-type': 'text/html' },
			});
		}
		throw new Error(`unexpected url ${url}`);
	};
	await assert.rejects(
		() =>
			runSearchChain('q', {
				configPath: tmpConfig({ providers: { primary: { kind: 'duckduckgo' }, fallbacks: [] } }),
				env: {},
				fetchImpl,
				setSearches: () => {},
				maxSearches: 5,
			}),
		/challenge page/,
	);
});