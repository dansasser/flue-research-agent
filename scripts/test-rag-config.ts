// Validation: RAG config (decision R6).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { loadRagConfig, validateRagConfig, defaultRagConfigPath, DEFAULT_SCORING } from '../src/tools/rag/config.ts';

const VALID = {
	sources: [
		{ name: 'context7', kind: 'context7', enabled: true },
		{ name: 'github', kind: 'github', enabled: true, api_key_env: 'GITHUB_TOKEN' },
		{ name: 'memory', kind: 'memory', enabled: false },
	],
};

test('valid config parses with sources + defaults filled in', () => {
	const { config, error } = validateRagConfig(VALID);
	assert.equal(error, null);
	assert.equal(config?.sources.length, 3);
	assert.equal(config?.sources[0].kind, 'context7');
	assert.deepEqual(config?.scoring.weights, DEFAULT_SCORING.weights);
	assert.equal(config?.scoring.topK, DEFAULT_SCORING.topK);
});

test('missing file means RAG disabled, not an error', () => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rag-'));
	const result = loadRagConfig(path.join(dir, 'nope.json'));
	assert.equal(result.config, null);
	assert.equal(result.error, null);
});

test('malformed JSON is a loud error', () => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rag-'));
	const file = path.join(dir, 'rag-config.json');
	fs.writeFileSync(file, '{ nope');
	const result = loadRagConfig(file);
	assert.equal(result.config, null);
	assert.match(result.error ?? '', /invalid JSON/);
});

test('a stray BOM is tolerated (bring-up defect lesson)', () => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rag-'));
	const file = path.join(dir, 'rag-config.json');
	fs.writeFileSync(file, '\uFEFF' + JSON.stringify(VALID));
	const result = loadRagConfig(file);
	assert.equal(result.error, null);
	assert.equal(result.config?.sources.length, 3);
});

test('unknown kind is a loud error', () => {
	const { config, error } = validateRagConfig({ sources: [{ name: 'x', kind: 'pinecone' }] });
	assert.equal(config, null);
	assert.match(error ?? '', /unknown kind/);
});

test('duplicate source names are a loud error', () => {
	const { error } = validateRagConfig({
		sources: [
			{ name: 'dup', kind: 'context7' },
			{ name: 'dup', kind: 'github' },
		],
	});
	assert.match(error ?? '', /duplicate source name/);
});

test('memory source without endpoint is valid (the orchestrator slot)', () => {
	const { config, error } = validateRagConfig({ sources: [{ name: 'memory', kind: 'memory' }] });
	assert.equal(error, null);
	assert.equal(config?.sources[0].endpoint, undefined);
});

test('trust override must be 0..1', () => {
	const bad = validateRagConfig({ sources: [{ name: 'x', kind: 'github', trust: 5 }] });
	assert.match(bad.error ?? '', /trust/);
	const good = validateRagConfig({ sources: [{ name: 'x', kind: 'github', trust: 0.4 }] });
	assert.equal(good.error, null);
	assert.equal(good.config?.sources[0].trust, 0.4);
});

test('scoring values are clamped into sane ranges', () => {
	const { config } = validateRagConfig({
		sources: VALID.sources,
		scoring: { topK: 9999, minScore: -3, lambda: 2, recencyHalfLifeDays: 0 },
	});
	assert.equal(config?.scoring.topK, 50);
	assert.equal(config?.scoring.minScore, 0);
	assert.equal(config?.scoring.lambda, 1);
	assert.equal(config?.scoring.recencyHalfLifeDays, 1);
});

test('the shipped example config validates', () => {
	const examplePath = path.join(process.cwd(), 'rag-config.example.json');
	const result = loadRagConfig(examplePath);
	assert.equal(result.error, null);
	assert.equal(result.config?.sources.length, 3);
	const kinds = result.config?.sources.map((s) => s.kind);
	assert.deepEqual(kinds, ['context7', 'github', 'memory']);
});

test('default path honors RAG_CONFIG_PATH override', () => {
	const prev = process.env.RAG_CONFIG_PATH;
	process.env.RAG_CONFIG_PATH = 'custom/rag.json';
	try {
		assert.equal(defaultRagConfigPath('/repo'), path.resolve('/repo', 'custom/rag.json'));
	} finally {
		if (prev === undefined) delete process.env.RAG_CONFIG_PATH;
		else process.env.RAG_CONFIG_PATH = prev;
	}
	assert.equal(defaultRagConfigPath('/repo'), path.join('/repo', 'rag-config.json'));
});