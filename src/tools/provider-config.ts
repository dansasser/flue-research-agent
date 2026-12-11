/**
 * Search provider configuration (decision R1, resolved 2026-12-10/11).
 *
 * The agent ships NO chosen provider. The operator owns a config file with a
 * primary and a fallback chain; each entry names a provider kind plus (for
 * keyful providers) the NAME of the env var holding its credential. Keys never
 * live in the config file or the repo — same rule as .env.
 *
 * Chain semantics: the primary is tried first; on failure or unusability the
 * fallbacks follow in order. If nothing is usable, the search tool has no
 * backend and the agent reports blocked honestly — it never invents results
 * and never falls back to an unconfigured provider.
 */
import fs from 'node:fs';
import path from 'node:path';

export type ProviderKind = 'tavily' | 'duckduckgo' | 'http';

export interface ProviderSpec {
	kind: ProviderKind;
	/** Name of the env var holding this provider's credential (keyful providers). */
	api_key_env?: string;
	/** Required for kind 'http'; endpoint base URL. */
	base_url?: string;
	/** Optional human label for logs/settlement. */
	name?: string;
}

export interface SearchConfig {
	providers: {
		primary: ProviderSpec;
		fallbacks: ProviderSpec[];
	};
}

export interface ResolvedProvider {
	spec: ProviderSpec;
	/** Resolved credential, or null for keyless providers (duckduckgo). */
	apiKey: string | null;
	/** Why this provider cannot run (missing key, missing base_url); null if usable. */
	unusableReason: string | null;
}

export interface ConfigLoadResult {
	/** null when no config file exists (search disabled, honestly). */
	config: SearchConfig | null;
	/** Loud failure: file exists but is invalid. Never silently disabled. */
	error: string | null;
}

const KINDS: ProviderKind[] = ['tavily', 'duckduckgo', 'http'];

function validateSpec(spec: unknown, where: string): string | null {
	if (typeof spec !== 'object' || spec === null) return `${where}: not an object`;
	const s = spec as Record<string, unknown>;
	if (!KINDS.includes(s.kind as ProviderKind)) {
		return `${where}: unknown provider kind ${JSON.stringify(s.kind)} (expected ${KINDS.join(' | ')})`;
	}
	if (s.kind === 'http' && (typeof s.base_url !== 'string' || s.base_url.length === 0)) {
		return `${where}: kind 'http' requires a non-empty base_url`;
	}
	if (s.api_key_env !== undefined && (typeof s.api_key_env !== 'string' || s.api_key_env.length === 0)) {
		return `${where}: api_key_env must be a non-empty string when present`;
	}
	return null;
}

/** Parse and validate a config document. Returns null error when valid. */
export function validateSearchConfig(doc: unknown): { config: SearchConfig | null; error: string | null } {
	if (typeof doc !== 'object' || doc === null) return { config: null, error: 'config: not an object' };
	const providers = (doc as Record<string, unknown>).providers;
	if (typeof providers !== 'object' || providers === null) return { config: null, error: 'config: missing "providers" object' };
	const p = providers as Record<string, unknown>;
	let err = validateSpec(p.primary, 'providers.primary');
	if (err) return { config: null, error: err };
	const fallbacks = p.fallbacks;
	if (fallbacks !== undefined) {
		if (!Array.isArray(fallbacks)) return { config: null, error: 'providers.fallbacks: not an array' };
		for (let i = 0; i < fallbacks.length; i++) {
			err = validateSpec(fallbacks[i], `providers.fallbacks[${i}]`);
			if (err) return { config: null, error: err };
		}
	} else {
		p.fallbacks = [];
	}
	return {
		config: {
			providers: {
				primary: p.primary as ProviderSpec,
				fallbacks: (p.fallbacks as ProviderSpec[]).slice(),
			},
		},
		error: null,
	};
}

/** Load the config file. Missing file => {config: null, error: null} (disabled). */
export function loadSearchConfig(filePath: string): ConfigLoadResult {
	let raw: string;
	try {
		raw = fs.readFileSync(filePath, 'utf8');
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
	return validateSearchConfig(doc);
}

/** Resolve credentials for a spec against an env map (defaults to process.env). */
export function resolveProvider(spec: ProviderSpec, env: Record<string, string | undefined> = process.env): ResolvedProvider {
	if (spec.kind === 'duckduckgo') return { spec, apiKey: null, unusableReason: null };
	const varName = spec.api_key_env;
	if (!varName) {
		return { spec, apiKey: null, unusableReason: `provider ${spec.kind} requires api_key_env (no credential env var named)` };
	}
	const value = env[varName];
	if (!value) return { spec, apiKey: null, unusableReason: `env var ${varName} (api_key_env for ${spec.kind}) is not set` };
	if (spec.kind === 'http' && !spec.base_url) {
		return { spec, apiKey: value, unusableReason: 'provider http requires base_url' };
	}
	return { spec, apiKey: value, unusableReason: null };
}

/**
 * The ordered chain of providers to try: primary first, then fallbacks.
 * Unusable entries are included with their reason so the agent can report
 * honestly which backends failed and why (settlement evidence), rather than
 * silently skipping them.
 */
export function providerChain(config: SearchConfig, env?: Record<string, string | undefined>): ResolvedProvider[] {
	return [config.providers.primary, ...config.providers.fallbacks].map((spec) => resolveProvider(spec, env));
}

/** Default config path: SEARCH_CONFIG_PATH env override, else repo-root file. */
export function defaultConfigPath(cwd: string = process.cwd()): string {
	const override = process.env.SEARCH_CONFIG_PATH?.trim();
	if (override) return path.resolve(cwd, override);
	return path.join(cwd, 'search-config.json');
}