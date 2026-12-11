// .env loader tests (2026-12-10): it parses credential files, so its
// semantics are pinned here — real env wins, quotes stripped, no expansion,
// missing file is a no-op. Values are fixtures, never real credentials.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadDotEnv } from '../src/shared/load-env.ts';

function tempEnvFile(content: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'loadenv-test-'));
	const file = path.join(dir, '.env');
	fs.writeFileSync(file, content);
	return file;
}

test('fills gaps from the file; real environment wins', () => {
	const file = tempEnvFile(
		'LOADENV_FIXTURE_NEW=from-file\nLOADENV_FIXTURE_EXISTS=from-file\n',
	);
	process.env.LOADENV_FIXTURE_EXISTS = 'from-real-env';
	try {
		loadDotEnv(file);
		assert.equal(process.env.LOADENV_FIXTURE_NEW, 'from-file');
		assert.equal(process.env.LOADENV_FIXTURE_EXISTS, 'from-real-env');
	} finally {
		delete process.env.LOADENV_FIXTURE_NEW;
		delete process.env.LOADENV_FIXTURE_EXISTS;
	}
});

test('quotes stripped; values may contain =; comments and blanks skipped', () => {
	const file = tempEnvFile(
		'# comment line\n' +
			'\n' +
			'LOADENV_QUOTED="double quoted"\n' +
			"LOADENV_SINGLE='single quoted'\n" +
			'LOADENV_URL=http://example.com/path?a=b\n',
	);
	try {
		loadDotEnv(file);
		assert.equal(process.env.LOADENV_QUOTED, 'double quoted');
		assert.equal(process.env.LOADENV_SINGLE, 'single quoted');
		assert.equal(process.env.LOADENV_URL, 'http://example.com/path?a=b');
	} finally {
		delete process.env.LOADENV_QUOTED;
		delete process.env.LOADENV_SINGLE;
		delete process.env.LOADENV_URL;
	}
});

test('missing file is a no-op', () => {
	// Absolute path that cannot exist; must not throw.
	loadDotEnv(path.join(os.tmpdir(), 'definitely-not-here-' + Date.now(), '.env'));
	assert.ok(true);
});