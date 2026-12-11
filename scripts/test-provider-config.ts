// Validation: search provider config (decision R1/R5).
// Run via: npm run test:validation
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {
	loadSearchConfig,
	validateSearchConfig,
	providerChain,
	resolveProvider,
	defaultConfigPath,
} from '../src/tools/provider-config.ts';

const VALID = {
	providers: {
		primary: { kind: 'tavily', api_key_env: 'TAVILY_API_KEY' },
		fallbacks: [{ kind: 'duckduckgo' }],
	},
};

test('valid config parses with primary + fallback order preserved', () => {
	const { config, error } = validateSearchConfig(VALID);
	assert.equal(error, null);
	assert.equal(config?.providers.primary.kind, 'tavily');
	assert.equal(config?.providers.fallbacks.length, 1);
	assert.equal(config?.providers.fallbacks[0].kind, 'duckduckgo');
});

test('missing fallbacks array is normalized to empty', () => {
	const { config, error } = validateSearchConfig({ providers: { primary: { kind: 'duckduckgo' } } });
	assert.equal(error, null);
	assert.deepEqual(config?.providers.fallbacks, []);
});

test('unknown provider kind is a loud error', () => {
	const { config, error } = validateSearchConfig({
		providers: { primary: { kind: 'google-plus' } },
	});
	assert.equal(config, null);
	assert.match(error ?? '', /unknown provider kind/);
});

test('http provider without base_url is a loud error', () => {
	const { config, error } = validateSearchConfig({
		providers: { primary: { kind: 'http' } },
	});
	assert.equal(config, null);
	assert.match(error ?? '', /base_url/);
});

test('http provider with base_url validates', () => {
	const { config, error } = validateSearchConfig({
		providers: { primary: { kind: 'http', base_url: 'https://search.example.com/v1' } },
	});
	assert.equal(error, null);
	assert.equal(config?.providers.primary.kind, 'http');
});

test('missing config file means disabled, not an error', () => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pc-'));
	const result = loadSearchConfig(path.join(dir, 'nope.json'));
	assert.equal(result.config, null);
	assert.equal(result.error, null);
});

test('malformed JSON in an existing config file is a loud error', () => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pc-'));
	const file = path.join(dir, 'search-config.json');
	fs.writeFileSync(file, '{ not json');
	const result = loadSearchConfig(file);
	assert.equal(result.config, null);
	assert.match(result.error ?? '', /invalid JSON/);
});

test('duckduckgo is keyless; tavily needs its env var', () => {
	const ddg = resolveProvider({ kind: 'duckduckgo' }, {});
	assert.equal(ddg.apiKey, null);
	assert.equal(ddg.unusableReason, null);

	const tv = resolveProvider({ kind: 'tavily', api_key_env: 'TAVILY_API_KEY' }, {});
	assert.equal(tv.apiKey, null);
	assert.match(tv.unusableReason ?? '', /TAVILY_API_KEY/);

	const tvOk = resolveProvider({ kind: 'tavily', api_key_env: 'TAVILY_API_KEY' }, { TAVILY_API_KEY: 'k' });
	assert.equal(tvOk.apiKey, 'k');
	assert.equal(tvOk.unusableReason, null);
});

test('keyful provider without api_key_env is unusable with a reason', () => {
	const r = resolveProvider({ kind: 'tavily' }, {});
	assert.equal(r.apiKey, null);
	assert.match(r.unusableReason ?? '', /requires api_key_env/);
});

test('chain is primary-then-fallbacks and flags unusable entries', () => {
	const { config } = validateSearchConfig({
		providers: {
			primary: { kind: 'tavily', api_key_env: 'TAVILY_API_KEY' },
			fallbacks: [{ kind: 'duckduckgo' }],
		},
	});
	const chain = providerChain(config!, { TAVILY_API_KEY: '' });
	assert.equal(chain.length, 2);
	assert.match(chain[0].unusableReason ?? '', /TAVILY_API_KEY/);
	assert.equal(chain[1].unusableReason, null);
});

test('the shipped example config validates and yields the documented chain', () => {
	const examplePath = path.join(process.cwd(), 'search-config.example.json');
	const result = loadSearchConfig(examplePath);
	assert.equal(result.error, null);
	const chain = providerChain(result.config!, {});
	assert.equal(chain.length, 2);
	assert.equal(chain[0].spec.kind, 'tavily');
	assert.equal(chain[1].spec.kind, 'duckduckgo');
});

test('default config path honors SEARCH_CONFIG_PATH override', () => {
	const prev = process.env.SEARCH_CONFIG_PATH;
	process.env.SEARCH_CONFIG_PATH = 'custom/search.json';
	try {
		const p = defaultConfigPath('/repo');
		assert.equal(p, path.resolve('/repo', 'custom/search.json'));
	} finally {
		if (prev === undefined) delete process.env.SEARCH_CONFIG_PATH;
		else process.env.SEARCH_CONFIG_PATH = prev;
	}
	const p2 = defaultConfigPath('/repo');
	assert.equal(p2, path.join('/repo', 'search-config.json'));
});