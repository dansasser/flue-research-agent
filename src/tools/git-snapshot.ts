import { defineTool } from '@flue/runtime';
import * as v from 'valibot';

/**
 * Git discipline (amendment 4, R16): a READ-ONLY view of the workspace git
 * state. Shared by the `git_snapshot` tool (model-facing) and the
 * `mark_task_complete` gate (deterministic enforcement) — the gate is the
 * teeth; this is the eyes.
 */

/**
 * NOTE: a type alias, not an interface — tool outputs are validated against
 * `ToolRunOutputValue` (an index-signature type), and only type aliases get
 * the implicit index signature interfaces lack.
 */
export type GitSnapshot = {
	/** Whether the workspace is a git work tree at all. */
	isRepo: boolean;
	/** Current branch name (null when unborn or not a repo). */
	branch: string | null;
	/** Dirty files (porcelain lines, capped). */
	dirtyFiles: string[];
	/** Recent commits, oneline format (capped). */
	recentCommits: string[];
	/** Local branches matching agent/* (short names). */
	agentBranches: string[];
};

interface ExecLike {
	exec(
		command: string,
		options?: { signal?: AbortSignal; timeoutMs?: number },
	): Promise<{ exitCode: number; stdout: string; stderr: string }>;
}

const DIRTY_CAP = 50;
const COMMITS_CAP = 10;

function lines(text: string): string[] {
	return text
		.split('\n')
		.map((l) => l.trim())
		.filter((l) => l.length > 0);
}

/** Read the git state. Never mutates anything. */
export async function readGitState(
	sandbox: ExecLike,
	signal?: AbortSignal,
): Promise<GitSnapshot> {
	const inside = await sandbox.exec('git rev-parse --is-inside-work-tree', { signal });
	if (inside.exitCode !== 0) {
		return { isRepo: false, branch: null, dirtyFiles: [], recentCommits: [], agentBranches: [] };
	}
	const branch = await sandbox.exec('git rev-parse --abbrev-ref HEAD', { signal });
	const status = await sandbox.exec('git status --porcelain', { signal });
	const log = await sandbox.exec('git log --oneline -10', { signal });
	const branches = await sandbox.exec(
		'git branch --list "agent/*" --format=%(refname:short)',
		{ signal },
	);
	return {
		isRepo: true,
		branch: branch.exitCode === 0 ? branch.stdout.trim() : null,
		dirtyFiles: status.exitCode === 0 ? lines(status.stdout).slice(0, DIRTY_CAP) : [],
		recentCommits: log.exitCode === 0 ? lines(log.stdout).slice(0, COMMITS_CAP) : [],
		agentBranches: branches.exitCode === 0 ? lines(branches.stdout) : [],
	};
}

/**
 * Find the repo's default branch: main, then master, then origin/HEAD.
 * Null when none can be established.
 */
export async function findDefaultBranch(
	sandbox: ExecLike,
	signal?: AbortSignal,
): Promise<string | null> {
	for (const candidate of ['main', 'master']) {
		const r = await sandbox.exec(`git rev-parse --verify ${candidate}`, { signal });
		if (r.exitCode === 0) return candidate;
	}
	const r = await sandbox.exec('git symbolic-ref refs/remotes/origin/HEAD', { signal });
	if (r.exitCode === 0) {
		const name = r.stdout.trim().replace(/^refs\/remotes\/origin\//, '');
		if (name && name !== 'origin/HEAD') return name;
	}
	return null;
}

export function createGitSnapshotTool() {
	return defineTool({
		name: 'git_snapshot',
		description:
			"Read-only snapshot of the workspace git state: current branch, dirty files, recent commits, and agent/* branches. This tool never changes anything. Use it at the start of a repo job to see the branch state, and before declaring completion — repo jobs settle only from an agent branch with commits, never from the default branch.",
		input: v.object({}),
		harness: true,
		async run({ harness, signal }) {
			const snap = await readGitState(harness.sandbox, signal);
			return { output: snap };
		},
	});
}