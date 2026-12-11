# How Middleware Works in Hono, and Recommended Patterns for Custom Middleware

## Question

How does middleware work in the Hono web framework, and what are the recommended patterns for writing custom middleware?

## Findings

### 1. The core model: handlers vs. middleware

Hono distinguishes two primitives. A **handler** should return a `Response` object, and only one handler will be called per request. A **middleware** should `await next()` and return nothing to call the next middleware, **or** return a `Response` to early-exit (short-circuit the chain). Conceptually, middleware executes before and after the handler and handles the `Request` and `Response` in an "onion structure" — work before `next()` wraps the downstream call, and work after `next()` runs on the way back out [c1, c2].

### 2. Registration and scoping

Middleware is registered with `app.use()` — or with an HTTP-method registration like `app.post()` — the same way handlers are, so you can easily scope middleware to specific paths (`app.use('/posts/*', cors())`) and specific HTTP methods (`app.post('/posts/*', basicAuth())`). Calling `app.use(mw)` matches all methods and all routes [c1].

### 3. Execution order

Execution order is determined by registration order. The code before `next()` in the first registered middleware runs first; the code after `next()` in that middleware runs last. The docs illustrate this with three middlewares wrapping a handler:

```
middleware 1 start
  middleware 2 start
    middleware 3 start
      handler
    middleware 3 end
  middleware 2 end
middleware 1 end
```

[c1]

### 4. Error handling: `next()` never throws

If a handler or any middleware throws, Hono catches the error itself — either passing it to your `app.onError()` callback or converting it to a 500 response — before returning it up the chain of middleware. A practical consequence: **`next()` will never throw**, so middleware does not need to wrap it in `try/catch/finally` [c1].

### 5. Recommended pattern: `createMiddleware()` from `hono/factory`

Writing a middleware inline in `app.use()` is fine for one-offs but limits reusability, so the docs recommend separating middleware into its own module/file. To do this without losing type definitions for `context` and `next`, use `createMiddleware()` from Hono's factory:

```ts
import { createMiddleware } from 'hono/factory'

const logger = createMiddleware(async (c, next) => {
  console.log(`[${c.req.method}] ${c.req.url}`)
  await next()
})
```

`createMiddleware` also accepts type generics (e.g. `{ Bindings: Bindings }`) [c1].

### 6. Extending the Context type-safely (`c.set` + `Variables`)

Middleware commonly passes data downstream by extending the context with `c.set()`. This is made type-safe by passing a `{ Variables: { yourVariable: YourVariableType } }` generic to `createMiddleware`:

```ts
const echoMiddleware = createMiddleware<{
  Variables: { echo: (str: string) => string }
}>(async (c, next) => {
  c.set('echo', (str) => str)
  await next()
})

app.get('/echo', echoMiddleware, (c) => c.text(c.var.echo('Hello!')))
```

[c1]

### 7. Type accumulation across chained middleware

When you chain middleware with `.use()`, Hono automatically accumulates the `Variables` types — each `.use()` call returns a new Hono instance with the merged type — so route handlers after the chain can access variables from *every* preceding middleware in a type-safe way (e.g. `c.var.user` and `c.var.db` after `.use(authMiddleware).use(dbMiddleware)`). This removes the need to manually declare a combined `Env` type upfront for most cases [c1].

### 8. Modifying the response after `next()`

Middleware can also modify the outgoing `Response`, including replacing it entirely after `await next()` (e.g. reassigning `c.res`). The canonical small example from the concepts doc is a timing middleware that records a start time, awaits `next()`, then sets an `X-Response-Time` header from the elapsed time; header additions after `next()` (e.g. `c.header('x-message', ...)`) are shown in the guide's custom-middleware examples [c1, c2].

### 9. Built-ins and third-party ecosystem

Hono ships built-in middleware (logger, cors, basic-auth, bearer-auth, etag, compress, etc.) that have no external dependencies, and a third-party middleware ecosystem (maintained in the honojs/middleware monorepo) for things like Sentry, Firebase Auth, and GraphQL servers. When embedding built-in middleware whose options depend on the context (e.g. `cors({ origin: c.env.CORS_ORIGIN })`), the docs show calling it inside a wrapper middleware using the `(c, next)` arguments [c1].

### Recommended-patterns summary

1. Keep custom middleware in separate modules and export them via `createMiddleware()` from `hono/factory` for type-preserving reuse [c1].
2. Attach data to the context with `c.set()` and declare it through the `Variables` generic so downstream handlers are type-safe; rely on `.use()` chaining to accumulate types [c1].
3. Do post-processing (headers, response rewriting) *after* `await next()`; do not wrap `next()` in try/catch since Hono handles thrown errors [c1].
4. Scope middleware precisely with path globs and method registrations rather than applying globally when not needed [c1].

## Citations

- **[c1]** Hono official documentation — "Middleware" (Guides): https://hono.dev/docs/guides/middleware — fetched 2026-12-11. Supports: handler/middleware definitions and early-exit; registration via `app.use`/`app.HTTP_METHOD` with path and method scoping; registration-order (onion) execution; error catching so `next()` never throws; `createMiddleware()` from `hono/factory` for reusable middleware; `c.set` + `Variables` generic; type accumulation across chained `.use()` calls; post-`next()` response modification; context-dependent built-in middleware usage; third-party middleware ecosystem.
- **[c2]** Hono official documentation — "Middleware" (Concepts): https://hono.dev/docs/concepts/middleware — fetched 2026-12-11. Supports: the onion-structure description of middleware handling `Request`/`Response` around the handler, and the `X-Response-Time` custom-middleware example.

## Limitations

- **RAG source coverage was partial.** The first `rag_search` query returned a single Context7 lead (a casbin middleware README in the honojs/middleware repo), which is about one specific third-party middleware rather than core middleware mechanics, so it was not cited. The second `rag_search` query returned no leads: Context7 responded HTTP 429 (rate-limited), the GitHub source returned 0 candidates, and the project-memory source is disabled in the operator config.
- The report therefore relies on the two official hono.dev documentation pages (guides + concepts), which were fetched and verified directly; these are the authoritative primary sources for the question.
- Documentation pages are living documents (last updated 2026-12-10 per the pages' metadata); details such as exact type-generic syntax may evolve between Hono versions. The claims here reflect the documentation as fetched on 2026-12-11.
- Code examples in the findings are quoted/condensed from the cited documentation pages.
