// Guard test suite — workspace confinement for the local() sandbox.
// Platform-neutral: runs on Windows Node and WSL/Linux Node with identical
// expectations (verified 2026-12-10 on both). Paths are built with node:path,
// so the suite exercises path.win32 on Windows and path.posix on Linux.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { local } from '@flue/runtime/node';
import { guardSandboxFactory } from '../src/shared/guarded-sandbox.ts';

/**
 * Fixture: a workspace root with one file inside, plus a sibling directory
 * outside holding a "secret". Both live under a fresh os.tmpdir() base so the
 * suite never touches the repo or anything real.
 */
function fixture() {
	const base = fs.mkdtempSync(path.join(os.tmpdir(), 'guard-test-'));
	const root = path.join(base, 'workspace');
	const outside = path.join(base, 'outside');
	fs.mkdirSync(root, { recursive: true });
	fs.mkdirSync(outside, { recursive: true });
	fs.writeFileSync(path.join(root, 'inside.txt'), 'hello from inside');
	fs.writeFileSync(path.join(outside, 'secret.txt'), 'SHOULD-NOT-BE-READABLE');
	const outsideFile = path.join(outside, 'secret.txt');
	return { base, root, outside, outsideFile };
}

function cleanup(base: string) {
	try {
		fs.rmSync(base, { recursive: true, force: true });
	} catch {
		// best effort
	}
}

async function guardedSandbox(root: string) {
	const factory = guardSandboxFactory(local({ cwd: root }));
	return factory.createSandbox({ id: 'guard-test' });
}

function rejectsConfinement(promise: Promise<unknown>, label: string) {
	return promise.then(
		() => assert.fail(`${label} should have been refused by the guard`),
		(e: unknown) => {
			const msg = e instanceof Error ? e.message : String(e);
			assert.match(msg, /confinement/i, `${label}: error should name confinement, got: ${msg}`);
		},
	);
}

// --- the guard enforces ---------------------------------------------------

test('readFile inside the workspace works', async () => {
	const { base, root } = fixture();
	try {
		const sb = await guardedSandbox(root);
		assert.equal(await sb.readFile('inside.txt'), 'hello from inside');
	} finally {
		cleanup(base);
	}
});

test('write+read roundtrip inside the workspace works', async () => {
	const { base, root } = fixture();
	try {
		const sb = await guardedSandbox(root);
		await sb.writeFile('sub/created.txt', 'roundtrip');
		assert.equal(await sb.readFile('sub/created.txt'), 'roundtrip');
		assert.equal(await sb.exists('sub/created.txt'), true);
	} finally {
		cleanup(base);
	}
});

test('traversal read outside is refused', async () => {
	const { base, root, outsideFile } = fixture();
	try {
		const sb = await guardedSandbox(root);
		const rel = path.relative(root, outsideFile);
		await rejectsConfinement(sb.readFile(rel), 'readFile(traversal)');
	} finally {
		cleanup(base);
	}
});

test('absolute path outside is refused', async () => {
	const { base, root, outsideFile } = fixture();
	try {
		const sb = await guardedSandbox(root);
		await rejectsConfinement(sb.readFile(outsideFile), 'readFile(abs outside)');
	} finally {
		cleanup(base);
	}
});

test('traversal write outside is refused', async () => {
	const { base, root } = fixture();
	try {
		const sb = await guardedSandbox(root);
		const target = path.relative(root, path.join(base, 'escape.txt'));
		await rejectsConfinement(sb.writeFile(target, 'x'), 'writeFile(traversal)');
		assert.equal(fs.existsSync(path.join(base, 'escape.txt')), false);
	} finally {
		cleanup(base);
	}
});

test('readdir of the parent is refused', async () => {
	const { base, root } = fixture();
	try {
		const sb = await guardedSandbox(root);
		await rejectsConfinement(sb.readdir('..'), 'readdir(..)');
	} finally {
		cleanup(base);
	}
});

test('stat/exists/mkdir/rm outside are refused', async () => {
	const { base, root, outside, outsideFile } = fixture();
	try {
		const sb = await guardedSandbox(root);
		await rejectsConfinement(sb.stat(outside), 'stat(outside)');
		await rejectsConfinement(sb.exists(outside), 'exists(outside)');
		await rejectsConfinement(sb.mkdir(path.join(outside, 'x')), 'mkdir(outside)');
		await rejectsConfinement(sb.rm(outsideFile), 'rm(outside)');
		assert.equal(fs.existsSync(outsideFile), true, 'the outside file must survive');
	} finally {
		cleanup(base);
	}
});

test('resolvePath still resolves (pure resolver, no access)', async () => {
	const { base, root } = fixture();
	try {
		const sb = await guardedSandbox(root);
		// Pure string resolution is allowed; the fs operations above are where
		// access is refused. resolvePath must not throw on traversal input.
		const resolved = sb.resolvePath('..');
		assert.equal(typeof resolved, 'string');
		assert.ok(resolved.length > 0);
	} finally {
		cleanup(base);
	}
});

// --- differential baseline: the guard is what adds enforcement ------------

test('baseline: vanilla local() does NOT confine (guard is load-bearing)', async () => {
	// If a future Flue version adds native confinement, this test fails and we
	// learn the guard may be redundant — that is a useful maintenance signal,
	// not a regression.
	const { base, root, outsideFile } = fixture();
	try {
		const factory = local({ cwd: root });
		const sb = await factory.createSandbox({ id: 'baseline-test' });
		const rel = path.relative(root, outsideFile);
		const content = await sb.readFile(rel); // must NOT throw on vanilla
		assert.equal(content, 'SHOULD-NOT-BE-READABLE');
	} finally {
		cleanup(base);
	}
});