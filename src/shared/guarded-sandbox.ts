import path from 'node:path';
import type { Sandbox, SandboxFactory } from '@flue/runtime';

/**
 * Workspace-confinement wrapper (security hardening, 2026-12-10).
 *
 * Empirical probe (2026-12-10, Flue 2.3.1): vanilla `local()` has NO
 * filesystem confinement — traversal reads/writes, absolute paths outside the
 * workspace, parent listings, and exec escapes are all allowed (cwd is a
 * default, not a boundary). The env allowlist IS enforced: the model's shell
 * sees ~16 allowlisted vars; API keys never reach it.
 *
 * This wrapper enforces confinement at the sandbox fs layer: every
 * path-taking operation resolves against the workspace root and is refused
 * when it escapes. The framework's default file tools (read/write/edit) route
 * through these methods, so file access becomes runtime-enforced instead of
 * prompt-enforced.
 *
 * Honest gaps (documented, not papered over):
 * - `exec` passes through unguarded: the bash tool runs arbitrary commands by
 *   design (repo work needs npm/git). Command-string inspection would be
 *   fragile false security. This agent is a general tool that runs on any
 *   computer the operator chooses — it is not tied to one machine or product.
 *   If a given run wants stronger isolation, that is an operator choice made
 *   per deployment (e.g. run the agent inside a container or VM), not a
 *   property of the agent itself.
 * - grep/glob shell out (rg/find) like bash: same gap class.
 * - Symlink/junction escapes: the guard validates lexical paths; a symlink
 *   inside the workspace pointing outside is not covered.
 */

export function guardSandbox(sandbox: Sandbox, root: string): Sandbox {
	const absRoot = path.resolve(root);

	function assertInside(p: string, op: string): void {
		const resolved = path.resolve(absRoot, p);
		const rel = path.relative(absRoot, resolved);
		const inside = rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
		if (!inside) {
			throw new Error(
				`Workspace confinement: ${op}('${p}') resolves outside the workspace ` +
					`(${absRoot}). Only files inside the workspace are accessible.`,
			);
		}
	}

	return {
		cwd: sandbox.cwd,
		readFile: async (p: string) => {
			assertInside(p, 'readFile');
			return sandbox.readFile(p);
		},
		readFileBuffer: async (p: string) => {
			assertInside(p, 'readFileBuffer');
			return sandbox.readFileBuffer(p);
		},
		writeFile: async (p: string, content: string | Uint8Array) => {
			assertInside(p, 'writeFile');
			return sandbox.writeFile(p, content);
		},
		stat: async (p: string) => {
			assertInside(p, 'stat');
			return sandbox.stat(p);
		},
		readdir: async (p: string) => {
			assertInside(p, 'readdir');
			return sandbox.readdir(p);
		},
		exists: async (p: string) => {
			assertInside(p, 'exists');
			return sandbox.exists(p);
		},
		mkdir: async (p: string) => {
			assertInside(p, 'mkdir');
			return sandbox.mkdir(p);
		},
		rm: async (p: string) => {
			assertInside(p, 'rm');
			return sandbox.rm(p);
		},
		// Pure resolver — no access happens here; the operations above validate.
		resolvePath: (p: string) => sandbox.resolvePath(p),
		// Documented gap: arbitrary commands by design; see header note.
		exec: (command: string, options?: { cwd?: string; env?: Record<string, string>; timeoutMs?: number; signal?: AbortSignal }) =>
			sandbox.exec(command, options),
	} as Sandbox;
}

/**
 * Factory-level guard for `useSandbox()`: every sandbox the factory produces
 * comes back wrapped. The confinement root is each sandbox's own reported
 * `cwd` — the root the factory was configured with — so the guard can never
 * drift from the factory's configuration.
 *
 * Platform note: `path.resolve`/`path.relative` are Node's platform modules
 * (`path.posix` on Linux, `path.win32` on Windows), so enforcement is
 * identical in behavior on both; on Linux it is strict by nature, on Windows
 * `path.win32.relative` already folds case differences (verified 2026-12-10).
 */
export function guardSandboxFactory(factory: SandboxFactory): SandboxFactory {
	async function wrap(sandbox: Sandbox): Promise<Sandbox> {
		return guardSandbox(sandbox, sandbox.cwd);
	}
	return {
		createSandbox: async (options: { id: string }) => wrap(await factory.createSandbox(options)),
		// Deprecated legacy path — wrap it too if the factory still exposes it.
		...(factory.createSessionEnv
			? { createSessionEnv: async (options: { id: string }) => wrap(await factory.createSessionEnv!(options)) }
			: {}),
	};
}