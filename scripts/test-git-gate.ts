import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gitDisciplineRefusal, settlementChurnWarning } from '../src/tools/goal-state.ts';

/**
 * A14 negative tests (amendment 4): the git-discipline gate's refusal paths,
 * driven by a fake sandbox with canned git output. Deterministic — no model,
 * no real repository.
 */

interface GateConfig {
	isRepo?: boolean;
	branch?: string | null;
	dirty?: string[];
	agentBranches?: string[];
	/** 'main' | 'master' | 'originHead' | null (none establishable). */
	defaultBranch?: 'main' | 'master' | 'originHead' | null;
	/** Commits ahead per branch name (for rev-list --count <default>..<branch>). */
	ahead?: Record<string, number>;
}

function fakeSandbox(cfg: GateConfig) {
	const isRepo = cfg.isRepo ?? true;
	const branch = cfg.branch ?? null;
	const dirty = cfg.dirty ?? [];
	const agentBranches = cfg.agentBranches ?? [];
	const defaultBranch = cfg.defaultBranch === undefined ? 'main' : cfg.defaultBranch;
	const ahead = cfg.ahead ?? {};
	return {
		async exec(command: string) {
			if (command.includes('rev-parse --is-inside-work-tree')) {
				return isRepo
					? { exitCode: 0, stdout: 'true\n', stderr: '' }
					: { exitCode: 128, stdout: '', stderr: 'fatal: not a git repository' };
			}
			if (command.includes('rev-parse --abbrev-ref HEAD')) {
				return branch
					? { exitCode: 0, stdout: `${branch}\n`, stderr: '' }
					: { exitCode: 128, stdout: '', stderr: 'fatal: ambiguous argument' };
			}
			if (command.includes('status --porcelain')) {
				return { exitCode: 0, stdout: dirty.length ? dirty.join('\n') + '\n' : '', stderr: '' };
			}
			if (command.includes('log --oneline')) {
				return { exitCode: 0, stdout: '', stderr: '' };
			}
			if (command.includes('branch --list')) {
				return {
					exitCode: 0,
					stdout: agentBranches.length ? agentBranches.join('\n') + '\n' : '',
					stderr: '',
				};
			}
			if (command.includes('rev-parse --verify main')) {
				return defaultBranch === 'main'
					? { exitCode: 0, stdout: 'abc123\n', stderr: '' }
					: { exitCode: 128, stdout: '', stderr: 'fatal: Needed a single revision' };
			}
			if (command.includes('rev-parse --verify master')) {
				return defaultBranch === 'master'
					? { exitCode: 0, stdout: 'abc123\n', stderr: '' }
					: { exitCode: 128, stdout: '', stderr: 'fatal: Needed a single revision' };
			}
			if (command.includes('symbolic-ref refs/remotes/origin/HEAD')) {
				return defaultBranch === 'originHead'
					? { exitCode: 0, stdout: 'refs/remotes/origin/trunk\n', stderr: '' }
					: { exitCode: 1, stdout: '', stderr: 'fatal: ref is not a symbolic ref' };
			}
			if (command.includes('rev-list --count')) {
				const m = command.match(/\.\.(.+)$/);
				const name = m ? m[1].trim() : '';
				const n = ahead[name] ?? 0;
				return { exitCode: 0, stdout: `${n}\n`, stderr: '' };
			}
			throw new Error(`fake sandbox: unexpected command: ${command}`);
		},
	};
}

test('not a git repository -> refused', async () => {
	const refusal = await gitDisciplineRefusal(fakeSandbox({ isRepo: false }), undefined);
	assert.ok(refusal);
	assert.match(refusal, /not a git repository/);
});

test('on default branch with uncommitted changes -> refused', async () => {
	const refusal = await gitDisciplineRefusal(
		fakeSandbox({ branch: 'main', dirty: [' M src/index.ts', '?? new-file.ts'] }),
		undefined,
	);
	assert.ok(refusal);
	assert.match(refusal, /default branch/);
	assert.match(refusal, /agent\/<task-slug>/);
	assert.match(refusal, /2 uncommitted/);
});

test('on default branch, clean, no agent branches -> refused (no commit evidence)', async () => {
	const refusal = await gitDisciplineRefusal(
		fakeSandbox({ branch: 'main', dirty: [], agentBranches: [] }),
		undefined,
	);
	assert.ok(refusal);
	assert.match(refusal, /no commits on an agent\/\* branch/);
});

test('agent branch with commits beyond main -> gate passes', async () => {
	const refusal = await gitDisciplineRefusal(
		fakeSandbox({
			branch: 'agent/feature',
			dirty: [],
			agentBranches: ['agent/feature'],
			ahead: { 'agent/feature': 2 },
		}),
		undefined,
	);
	assert.equal(refusal, null);
});

test('agent branch with zero commits beyond main -> refused', async () => {
	const refusal = await gitDisciplineRefusal(
		fakeSandbox({
			branch: 'agent/empty',
			dirty: [],
			agentBranches: ['agent/empty'],
			ahead: { 'agent/empty': 0 },
		}),
		undefined,
	);
	assert.ok(refusal);
	assert.match(refusal, /no commits on an agent\/\* branch/);
});

test('branch name with shell metacharacters is skipped, not executed', async () => {
	// The only agent branch has a metacharacter name -> skipped -> no evidence.
	const refusal = await gitDisciplineRefusal(
		fakeSandbox({
			branch: 'main',
			dirty: [],
			agentBranches: ['agent/;echo-pwned'],
			ahead: { 'agent/;echo-pwned': 3 },
		}),
		undefined,
	);
	assert.ok(refusal);
	assert.match(refusal, /no commits on an agent\/\* branch/);
});

test('no establishable default branch -> refused with operator guidance', async () => {
	const refusal = await gitDisciplineRefusal(
		fakeSandbox({
			branch: 'agent/feature',
			dirty: [],
			agentBranches: ['agent/feature'],
			defaultBranch: null,
			ahead: { 'agent/feature': 1 },
		}),
		undefined,
	);
	assert.ok(refusal);
	assert.match(refusal, /cannot establish a default branch/);
});

test('origin/HEAD default branch (trunk) with agent commits -> passes', async () => {
	const refusal = await gitDisciplineRefusal(
		fakeSandbox({
			branch: 'agent/feature',
			dirty: [],
			agentBranches: ['agent/feature'],
			defaultBranch: 'originHead',
			ahead: { 'agent/feature': 1 },
		}),
		undefined,
	);
	assert.equal(refusal, null);
});

test('master default branch with dirty main -> refused', async () => {
	const refusal = await gitDisciplineRefusal(
		fakeSandbox({
			branch: 'master',
			dirty: [' M README.md'],
			defaultBranch: 'master',
		}),
		undefined,
	);
	assert.ok(refusal);
	assert.match(refusal, /default branch/);
});

// --- settlement churn warning (2026-12-10): warn, never refuse ------------

test('churn warning: dirty tracked files are surfaced, untracked excluded', async () => {
	const warning = await settlementChurnWarning(
		fakeSandbox({
			branch: 'agent/feature',
			dirty: [' M .tshy/main.d.ts.map', '?? scratch.txt'],
		}),
		undefined,
	);
	assert.match(warning, /1 tracked file\(s\) are dirty/);
	assert.match(warning, /\.tshy\/main\.d\.ts\.map/);
	assert.ok(!warning.includes('scratch.txt'), 'untracked files are excluded');
});

test('churn warning: clean tree -> empty warning', async () => {
	const warning = await settlementChurnWarning(
		fakeSandbox({ branch: 'agent/feature', dirty: [] }),
		undefined,
	);
	assert.equal(warning, '');
});

test('churn warning: only untracked files -> empty warning', async () => {
	const warning = await settlementChurnWarning(
		fakeSandbox({ branch: 'agent/feature', dirty: ['?? scratch.txt'] }),
		undefined,
	);
	assert.equal(warning, '');
});