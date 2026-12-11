import { createAgentRouter } from '@flue/runtime/routing';
import { Hono } from 'hono';
import { createHttpAuthMiddleware } from './shared/http-auth.ts';
import { loadDotEnv } from './shared/load-env.ts';
import { ResearchAgent } from './agents/research-agent.ts';

// Vite (which owns dev server and builds) does not put .env into
// process.env; load it so the HTTP surface is self-sufficient. Real
// environment variables still win (see load-env.ts).
loadDotEnv();

const app = new Hono();

// Operator auth: bearer token required on every request; fail closed when
// CODE_AGENT_HTTP_TOKEN is not configured. See src/shared/http-auth.ts.
app.use('*', createHttpAuthMiddleware());

// One POST per message; the conversation id is the last path segment:
//
//   curl -X POST http://localhost:5173/agents/research/my-task-1 \
//     -H 'content-type: application/json' \
//     -H "Authorization: Bearer $CODE_AGENT_HTTP_TOKEN" \
//     -d '{"kind":"user","body":"Research whether X, and report with citations."}'
app.route('/agents/research', createAgentRouter(ResearchAgent));

export default app;