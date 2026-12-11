/**
 * Research agent runtime configuration (environment-only credentials; public
 * repo rule). Mirrors the sibling coding agent's config shape, trimmed to what
 * the research loop needs: workspace, budgets, model endpoint.
 */
import fs from 'node:fs';
import path from 'node:path';

export interface ResearchConfig {
	/** Target workspace directory for runs. */
	workspace: string;
	/** Global iteration cap for the bounded loop. */
	maxIterations: number;
	/** Attempts allowed per task-graph node. */
	nodeAttemptCap: number;
	/** web_search budget per session. */
	maxSearches: number;
	/** Gorombo Connect base URL (OpenAI-compatible chat completions). */
	connectBaseUrl: string;
}

function intEnv(name: string, fallback: number): number {
	const raw = process.env[name]?.trim();
	if (!raw) return fallback;
	const n = Number.parseInt(raw, 10);
	return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function loadConfig(cwd: string = process.cwd()): ResearchConfig {
	const wsEnv = process.env.CODE_AGENT_WORKSPACE?.trim();
	const workspace = path.resolve(wsEnv && wsEnv.length > 0 ? wsEnv : path.join(cwd, 'workspaces', 'default'));
	// A missing workspace directory is a configuration error, not a silent default.
	if (!fs.existsSync(workspace)) {
		throw new Error(`workspace directory does not exist: ${workspace} (set CODE_AGENT_WORKSPACE or create it)`);
	}
	return {
		workspace,
		maxIterations: intEnv('CODE_AGENT_MAX_ITERATIONS', 12),
		nodeAttemptCap: intEnv('CODE_AGENT_NODE_ATTEMPT_CAP', 5),
		maxSearches: intEnv('CODE_AGENT_MAX_SEARCHES', 6),
		connectBaseUrl:
			process.env.GOROMBO_CONNECT_BASE_URL?.trim() || 'https://connect.gorombo.com/qwen/v1',
	};
}