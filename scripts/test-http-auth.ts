// HTTP operator-auth tests (D5 consequence, 2026-12-10).
// Exercises the real middleware (src/shared/http-auth.ts) on a minimal Hono
// app via app.request() — no network, no model, no agent import (the agent
// module pulls in .md skill imports that only the Flue toolchain resolves).
// The token below is a test fixture, not a credential.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Hono } from 'hono';
import { createHttpAuthMiddleware } from '../src/shared/http-auth.ts';

const TOKEN = 'test-token-abc123';

function makeApp() {
	const app = new Hono();
	app.use('*', createHttpAuthMiddleware());
	app.get('/agents/coding/x', (c) => c.json({ ok: true }));
	return app;
}

test('no token configured -> 503 (fail closed, before routing)', async () => {
	const saved = process.env.CODE_AGENT_HTTP_TOKEN;
	delete process.env.CODE_AGENT_HTTP_TOKEN;
	try {
		const res = await makeApp().request('/agents/coding/x');
		assert.equal(res.status, 503);
	} finally {
		if (saved !== undefined) process.env.CODE_AGENT_HTTP_TOKEN = saved;
	}
});

test('no Authorization header -> 401', async () => {
	process.env.CODE_AGENT_HTTP_TOKEN = TOKEN;
	const res = await makeApp().request('/agents/coding/x');
	assert.equal(res.status, 401);
});

test('wrong token -> 401', async () => {
	process.env.CODE_AGENT_HTTP_TOKEN = TOKEN;
	const res = await makeApp().request('/agents/coding/x', {
		headers: { authorization: 'Bearer definitely-wrong-token' },
	});
	assert.equal(res.status, 401);
});

test('token without the Bearer scheme -> 401', async () => {
	process.env.CODE_AGENT_HTTP_TOKEN = TOKEN;
	const res = await makeApp().request('/agents/coding/x', {
		headers: { authorization: TOKEN },
	});
	assert.equal(res.status, 401);
});

test('correct token passes auth and reaches the route (200)', async () => {
	process.env.CODE_AGENT_HTTP_TOKEN = TOKEN;
	const res = await makeApp().request('/agents/coding/x', {
		headers: { authorization: `Bearer ${TOKEN}` },
	});
	assert.equal(res.status, 200);
});