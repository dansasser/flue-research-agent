/**
 * RAG source + scoring configuration (decision R6).
 *
 * Same philosophy as the search provider config (R1/R5): the operator owns
 * the config file; the agent ships no sources. Credentials are referenced by
 * env-var NAME — keys never live in the config file or the repo. Invalid
 * config fails loudly; a missing file means RAG is honestly disabled.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { RagSourceKind } from './types.ts';

export interface RagSourceSpec {
	name: string;
	kind: RagSourceKind;
	enabled: boolean;
	/** Name of the env var holding this source's credential (optional). */
	api_key_env?: string;
	/** memory kind: HTTP endpoint the orchestrator serves candidates from. */
	endpoint?: string;
	/** github kind: bounded README fetches for top repos (default 2). */
	readme_fetches?: number;
	/** context7 kind: libraries to expand per query (default 3). */
	libraries?: number;
	/** Operator trust override (0..1); replaces the kind base when present. */
	trust?: number;
}

export interface RagScoringConfig {
	weights: { queryMatch: number; authority: number; recency: number };
	minScore: number;
	topK: number;
	lambda: number;
	recencyHalfLifeDays: number;
}

export interface RagBudgetConfig {
	maxCandidatesPerSource: number;
	maxRagQueriesPerSession: number;
}

export interface RagConfig {
	sources: RagSourceSpec[];
	scoring: RagScoringConfig;
	budget: RagBudgetConfig;
}

export interface RagConfigLoadResult {
	/** null when no config file exists (RAG disabled, honestly). */
	config: RagConfig | null;
	/** Loud failure: file exists but is invalid. Never silently disabled. */
	error: string | null;
}

const KINDS: RagSourceKind[] = ['context7', 'github', 'memory', 'http'];

export const DEFAULT_SCORING: RagScoringConfig = {
	weights: { queryMatch: 0.5, authority: 0.3, recency: 0.2 },
	minScore: 0.25,
	topK: 8,
	lambda: 0.75,
	recencyHalfLifeDays: 180,
};

export const DEFAULT_BUDGET: RagBudgetConfig = {
	maxCandidatesPerSource: 10,
	maxRagQueriesPerSession: 8,
};

function num(v: unknown, fallback: number, min: number, max: number): number {
	if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
	return Math.max(min, Math.min(max, v));
}

/** Parse and validate a rag-config document. */
export function validateRagConfig(doc: unknown): { config: RagConfig | null; error: string | null } {
	if (typeof doc !== 'object' || doc === null) return { config: null, error: 'rag config: not an object' };
	const root = doc as Record<string, unknown>;

	const rawSources = root.sources;
	if (!Array.isArray(rawSources)) return { config: null, error: 'rag config: missing "sources" array' };
	const sources: RagSourceSpec[] = [];
	const names = new Set<string>();
	for (let i = 0; i < rawSources.length; i++) {
		const where = `sources[${i}]`;
		const s = rawSources[i] as Record<string, unknown>;
		if (typeof s !== 'object' || s === null) return { config: null, error: `${where}: not an object` };
		if (typeof s.name !== 'string' || !s.name) return { config: null, error: `${where}: missing name` };
		if (names.has(s.name)) return { config: null, error: `${where}: duplicate source name ${s.name}` };
		names.add(s.name);
		if (!KINDS.includes(s.kind as RagSourceKind)) {
			return { config: null, error: `${where}: unknown kind ${JSON.stringify(s.kind)} (expected ${KINDS.join(' | ')})` };
		}
		if (s.enabled !== undefined && typeof s.enabled !== 'boolean') {
			return { config: null, error: `${where}: enabled must be a boolean` };
		}
		if (s.kind === 'memory' && (s.endpoint === undefined || typeof s.endpoint !== 'string')) {
			// Not an error: the orchestrator supplies the store later. The
			// retriever skips honestly with a named reason.
		}
		if (s.trust !== undefined && (typeof s.trust !== 'number' || s.trust < 0 || s.trust > 1)) {
			return { config: null, error: `${where}: trust must be a number in 0..1` };
		}
		sources.push({
			name: s.name,
			kind: s.kind as RagSourceKind,
			enabled: s.enabled !== false,
			api_key_env: typeof s.api_key_env === 'string' ? s.api_key_env : undefined,
			endpoint: typeof s.endpoint === 'string' ? s.endpoint : undefined,
			readme_fetches: typeof s.readme_fetches === 'number' ? s.readme_fetches : undefined,
			libraries: typeof s.libraries === 'number' ? s.libraries : undefined,
			trust: typeof s.trust === 'number' ? s.trust : undefined,
		});
	}

	const rawScoring = (root.scoring ?? {}) as Record<string, unknown>;
	const rawWeights = (rawScoring.weights ?? {}) as Record<string, unknown>;
	const scoring: RagScoringConfig = {
		weights: {
			queryMatch: num(rawWeights.queryMatch, DEFAULT_SCORING.weights.queryMatch, 0, 1),
			authority: num(rawWeights.authority, DEFAULT_SCORING.weights.authority, 0, 1),
			recency: num(rawWeights.recency, DEFAULT_SCORING.weights.recency, 0, 1),
		},
		minScore: num(rawScoring.minScore, DEFAULT_SCORING.minScore, 0, 1),
		topK: Math.round(num(rawScoring.topK, DEFAULT_SCORING.topK, 1, 50)),
		lambda: num(rawScoring.lambda, DEFAULT_SCORING.lambda, 0, 1),
		recencyHalfLifeDays: Math.round(num(rawScoring.recencyHalfLifeDays, DEFAULT_SCORING.recencyHalfLifeDays, 1, 3650)),
	};

	const rawBudget = (root.budget ?? {}) as Record<string, unknown>;
	const budget: RagBudgetConfig = {
		maxCandidatesPerSource: Math.round(num(rawBudget.maxCandidatesPerSource, DEFAULT_BUDGET.maxCandidatesPerSource, 1, 100)),
		maxRagQueriesPerSession: Math.round(num(rawBudget.maxRagQueriesPerSession, DEFAULT_BUDGET.maxRagQueriesPerSession, 1, 100)),
	};

	return { config: { sources, scoring, budget }, error: null };
}

/** Load rag-config.json. Missing file => {config: null, error: null} (disabled). */
export function loadRagConfig(filePath: string): RagConfigLoadResult {
	let raw: string;
	try {
		raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''); // tolerate stray BOM
	} catch (e) {
		const code = (e as NodeJS.ErrnoException).code;
		if (code === 'ENOENT') return { config: null, error: null };
		return { config: null, error: `cannot read ${filePath}: ${String(e)}` };
	}
	let doc: unknown;
	try {
		doc = JSON.parse(raw);
	} catch (e) {
		return { config: null, error: `${filePath}: invalid JSON: ${String(e)}` };
	}
	return validateRagConfig(doc);
}

/** Default config path: RAG_CONFIG_PATH env override, else repo-root file. */
export function defaultRagConfigPath(cwd: string = process.cwd()): string {
	const override = process.env.RAG_CONFIG_PATH?.trim();
	if (override) return path.resolve(cwd, override);
	return path.join(cwd, 'rag-config.json');
}