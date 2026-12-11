import { timingSafeEqual } from 'node:crypto';
import type { MiddlewareHandler } from 'hono';

/**
 * Operator auth middleware for the HTTP surface (D5 consequence, 2026-12-10).
 *
 * The agent has a shell and filesystem access, and the local() sandbox is not
 * an isolation boundary — so the HTTP surface requires a bearer token. The
 * token lives in the server environment (`CODE_AGENT_HTTP_TOKEN`, via .env —
 * never in the repo). Fail closed: with no token configured, every request is
 * refused before routing (503), so a misconfigured server never exposes the
 * agent.
 *
 * Extracted from app.ts as its own module so it is unit-testable without
 * importing the agent module (which pulls in .md skill imports that only the
 * Flue build toolchain resolves).
 */
export function createHttpAuthMiddleware(): MiddlewareHandler {
	return async (c, next) => {
		// Read per request: the environment is settled by the time requests are
		// served, and this avoids a load-order race with .env ingestion.
		const expected = process.env.CODE_AGENT_HTTP_TOKEN?.trim();
		if (!expected) {
			return c.json(
				{
					error:
						'HTTP auth not configured: set CODE_AGENT_HTTP_TOKEN in the server environment (.env).',
				},
				503,
			);
		}
		const header = c.req.header('authorization') ?? '';
		const provided = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
		const a = Buffer.from(provided);
		const b = Buffer.from(expected);
		// timingSafeEqual requires equal lengths; a length mismatch fails closed.
		const ok = a.length === b.length && timingSafeEqual(a, b);
		if (!ok) {
			return c.json({ error: 'Unauthorized: a valid Bearer token is required.' }, 401);
		}
		await next();
	};
}