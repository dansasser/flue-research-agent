import fs from 'node:fs';
import path from 'node:path';

/**
 * Minimal .env loader (no dependencies).
 *
 * Why: the flue CLI loads `.env` for `flue run`, but Vite (which owns the dev
 * server and production builds per the flue CLI) does not put `.env` into
 * `process.env` — so the HTTP surface would otherwise start with an empty
 * environment and the auth middleware would fail closed (503) even when `.env`
 * is correctly configured. Loading it at app-module scope makes the served
 * app self-sufficient in every context (vite dev, built server, direct import).
 *
 * Semantics (dotenv-style):
 * - Keys already present in the real environment WIN — `.env` only fills gaps.
 * - `#` comments and blank lines are skipped; the first `=` splits key/value
 *   (values may contain `=`, e.g. URLs); matching surrounding quotes are
 *   stripped; no variable expansion.
 * - Values are never logged or echoed. A missing `.env` is a no-op.
 */
export function loadDotEnv(file = '.env'): void {
	let text: string;
	try {
		text = fs.readFileSync(path.resolve(process.cwd(), file), 'utf8');
	} catch {
		return; // No .env — rely on the real environment.
	}
	for (const rawLine of text.split(/\r?\n/)) {
		const line = rawLine.trim();
		if (!line || line.startsWith('#')) continue;
		const eq = line.indexOf('=');
		if (eq <= 0) continue;
		const key = line.slice(0, eq).trim();
		let value = line.slice(eq + 1).trim();
		if (
			(value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
			(value.startsWith("'") && value.endsWith("'") && value.length >= 2)
		) {
			value = value.slice(1, -1);
		}
		if (process.env[key] === undefined) {
			process.env[key] = value;
		}
	}
}