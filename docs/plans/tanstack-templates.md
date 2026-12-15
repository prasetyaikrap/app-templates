# TanStack Start templates (simple, admin, fullstack) and OAuth2 auth

## Goal

Add three TanStack Start templates to this repo, all with the same package set (Chakra UI, TanStack, Tiptap, TanStack
Table, socket.io, ... are boilerplate features every variant keeps):

| Template | Source | What it is |
|---|---|---|
| `tanstack-start` | `tanstack-vite-boilerplate` | Frontend only, no auth, no admin panel |
| `tanstack-start-admin` | `tanstack-vite-boilerplate` | The boilerplate as it is, with its `AuthProvider` implemented against `go-echo-auth`'s OAuth2 |
| `tanstack-start-fullstack` | `prasetya-web` | Frontend + Drizzle/Postgres backend in `src/services`, own session auth |

Runs **after** `go-scoped-rbac.md`: the admin template reads `/auth/me`'s `access` contract defined there.

Source paths:
- `BOILERPLATE/…` = `/home/prasetya-moonlay/Projects/Personal/tanstack-vite-boilerplate/…`
- `WEB/…` = `/home/prasetya-moonlay/Projects/Personal/prasetya-web/…`

## Decisions (agreed)

1. **Names**: `tanstack-start`, `tanstack-start-admin`, `tanstack-start-fullstack` (permanent once published).
2. **Simple** = boilerplate minus auth, admin layout, RBAC, menus and the `_app`/`unauthorized` routes. Every feature
   package and component stays.
3. **Fullstack keeps session auth** (httpOnly session cookie owned by its own server). No OAuth2: one first-party app
   on one origin. `prasetya-web` is the boilerplate plus custom services: the boilerplate is the generic reference
   when stripping site-specific content.
4. **Admin auth runs on the TanStack server** (server functions): PKCE, code exchange, refresh and revoke happen
   server-side; access and refresh tokens live in **httpOnly** cookies, never readable by browser JS.
5. **Refresh is single-flight**: refresh tokens rotate, so concurrent refreshes for one session share one request.
6. **`/oauth/token` is RFC 6749** (token fields at the top level); the auth code reads it with a dedicated call, not
   the envelope-based `RestClient`. Every other endpoint keeps the `{code, message, data}` envelope.
7. **Server-to-API calls forward the browser's IP** in `X-Forwarded-For` (paired with `TRUSTED_PROXIES` in Go).
8. **Mock mode**: with `VITE_APP_USE_MOCK=true` the admin template keeps today's blueprint behaviour (mock user, no
   backend), so it runs without `go-echo-auth`. Templates never depend on each other.
9. **Access shape** keeps the key `global`: `{ global: string[], scopes: { [type]: { [id]: string[] } } }`.
10. **Account pages**: `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`.

## Conventions for every step

- Use `bun run import` to copy a boilerplate in (rule 5 of the repo `instruction.md`), never manual copying.
- Inside a template, follow that template's own `instruction.md` (tabs, double quotes, Biome, comments only on
  declarations, data flow component → hook → data provider → `RestClient`).
- Each template step ends with `bunx tsc --noEmit`, `bun run test` and `bun run check` inside the template (run
  `bun install` there first; `node_modules` is never committed), and `bun run validate` at the repo root.

## Steps

- [x] **1. Import the admin template**
  - `bun run import ../tanstack-vite-boilerplate tanstack-start-admin --lang node --desc "TanStack Start + Chakra UI with admin panel and OAuth2 login (go-echo-auth)"`.
  - Check skipped files (`.tanstack`, `.vscode`, `node_modules`, `.cta.json`?); remove the boilerplate's
    `docs/plans/` from the copy; add `.env_example` (the boilerplate has none) with every `VITE_*` var in
    `src/configs/envs.ts`.

- [x] **2. Import the fullstack template**
  - `bun run import ../prasetya-web tanstack-start-fullstack --lang node --desc "TanStack Start + Chakra UI fullstack with Drizzle (Postgres) and session auth"`.
  - Strip what is personal to prasetya-web (content, branding, `docs/plans/`, seed data), using the boilerplate as
    the reference; keep `src/services`, Drizzle config, scripts and session auth. Confirm `.env_example` has no real
    values. Make its `UserInfo.access` the decision 9 shape.

- [x] **3. Create the simple template**
  - `bun run import ../tanstack-vite-boilerplate tanstack-start` (the folder exists with only `.gitkeep`; the
    existing `templates.json` entry is kept, description updated).
  - Remove: `src/routes/_app`, `src/routes/unauthorized`, `providers/authentications`, `providers/rbac`,
    `providers/menus`, `configs/permissions`, `configs/mock-user`, admin/authenticated layouts, permission gates,
    and their entries in `resource-provider`, hooks and docs. Keep the showcase at `/`, data provider, rest client,
    every UI/form/table component.
  - Update its `instruction.md`/`README.md` to match.

- [x] **4. Admin: server-side session plumbing (replaced by step 12)**
  - `envs.ts`: `APP_AUTH_SERVICE_HOST` (exists), new `APP_OAUTH_CLIENT_ID` (default `web`).
  - Server-only helpers (`*.server.ts`): httpOnly cookie read/write/clear for access + refresh tokens (`Secure` in
    production, `SameSite=Lax`, `Path=/`), PKCE verifier/challenge (S256, Web Crypto), a token client for
    `/oauth/authorize` and `/oauth/token` (form-encoded, RFC body, maps `error`/`error_description` to `AppError`),
    single-flight refresh, `X-Forwarded-For` forwarding.
  - `RestClient` server calls send `Authorization: Bearer <access>` from the cookie.
  - Unit tests: PKCE, token client error mapping, single-flight refresh.

- [x] **5. Admin: AuthProvider (replaced by step 12)**
  - Implement every method through server functions, keeping the existing signatures and return shapes:
    `login` (authorize + token, set cookies), `check` (`/auth/me`, one refresh on 401, else `logout: true`),
    `getIdentity` (`/auth/me` → `UserInfo`, `access` as decision 9, `name` from `full_name`), `logout`
    (`/oauth/revoke` + clear cookies), `register`, `forgotPassword`, `updatePassword` (reset with token), and a new
    `verifyEmail`.
  - `VITE_APP_USE_MOCK=true` keeps the mock results and `MOCK_USER`.
  - Tests for the mapping and the mock switch.

- [x] **6. Admin: account pages and route guard**
  - Routes `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email` (React Hook Form + Zod,
    existing form components, unauthorized layout), honoring `redirect` search param.
  - `_app/route.tsx`: unauthenticated → `/login?redirect=…` (today it redirects to `/`).

- [x] **7. Admin: permissions**
  - `APP_PERMISSION` lists `go-echo-auth`'s catalog keys (global) plus the existing demo scoped permissions;
    `RBAC_SCOPE` keeps `org`/`project` as the demo scope types with a comment that a project registers the same
    types in Go's `SCOPE_TYPES`. `MOCK_USER` and demo routes keep working in mock mode.

- [x] **8. Docs, registry and version**
  - Each template's `README.md`/`instruction.md`: auth flow, env vars, mock mode, pairing with `go-echo-auth`
    (`allowed_origins` not needed for server calls, `TRUSTED_PROXIES` needed).
  - `templates.json` descriptions, root `README.md` template list.
  - Bump `version` in the root `package.json` (new packages). Repo checks: `bun run typecheck`, `bun run validate`.
    No publish.

- [x] **9. Admin: protected API calls through the server (replaced by step 12)**
  - The tokens are httpOnly, so browser code cannot send `Authorization`. A server function proxies data calls:
    the browser sends method, path and body; the server adds `Bearer <access token>` (refresh first when needed,
    one refresh-and-retry on a 401), `X-Forwarded-For` and the client headers, and calls `API_SERVICE_HOST`.
  - The proxy never takes a host from the browser, never forwards `Authorization`/`Cookie` from it, and only
    reaches the configured base URL.
  - `RestClient` accepts an optional `fetcher`; `newProtectedClient(routers)` is the one place that picks the
    transport (proxy now), so a client-only variant swaps just that file.
  - Tests for the proxy (path checks, Bearer, refresh and retry, error mapping) and the client transport.
  - README and `instruction.md`: how to write a protected data provider, `API_SERVICE_HOST`, limits (JSON only).

- [x] **10. Utils layout**
  - Each template's `src/utils/` is split into `common/` (browser-safe, exported by `utils/index.ts`) and `server/`
    (`*.server.ts`, exported by `utils/server/index.ts`); tests stay next to their files.
  - Admin: the authentication-scope helpers (PKCE, OAuth client, session, session cookies, `auth.server`, route guard)
    move into `providers/authentications/`.

- [x] **11. Admin: merge small provider files**
  - PKCE into the OAuth client, session cookies into the session, the `/auth/me` mapper into the service, the two
    auth singleton files and the server-side interceptors into `auth.server.ts`, `proxy-fetch` into
    `protected-client.ts`. Tests merge with their files. `api-proxy-instance.server.ts` stays a separate
    `.server.ts` file so the server function does not pull server-only code into the browser bundle.

- [x] **12. Admin: browser-side OAuth2 (replaces steps 4, 5 and 9)**
  - Same flow as briq's frontend: tokens in httpOnly cookies written and read through the cookie server functions
    (`setCookies`, `getCookies`, `deleteCookies`); the browser calls `go-echo-auth` directly, so it needs
    `allowed_origins`. `authRequestInterceptor` adds the Bearer token (refreshing first when only the refresh cookie
    is left) and `authResponseInterceptor` refreshes once on a 401 and retries.
  - `arctic`'s `OAuth2Client` does the code exchange, refresh and revoke and generates the PKCE pair; only
    `/oauth/authorize` (email and password as JSON) and `/auth/*` use `RestClient`.
  - Refresh reads the refresh cookie right before each call, one refresh in flight per tab; a failed refresh clears
    the cookies. One `storeTokens` function writes the cookies, so a future SSO login reuses it.
  - Removed: the server-side session, OAuth client, service, API proxy, protected client and `SERVER_ENVS`; the
    `RestClient` `fetcher` option; the `getClientIp` util. `VITE_APP_AUTH_SERVICE_HOST` and `VITE_APP_OAUTH_CLIENT_ID`
    return.
  - Tests, README and `instruction.md` follow the new flow; mock mode keeps working.

- [x] **13. Admin: session handling and tests**
  - `Logout` button wired (`useLogout`: logout, empty the query cache, go to `/login`); a global 401 handler on the
    QueryClient clears the cache and redirects to `/login?redirect=`; the `_app` guard caches the identity for 60 s.
  - Account pages use i18n (`auth.*` keys in `en` and `id`); tests for the pages, `auth-guard`, `useLogout`, the 401
    handler, the `_app` guard and the locales.
  - `cookie-es` declared; unused `js-cookie` helpers removed from the admin template.

- [x] **14. Admin: review fixes**
  - `getSafeRedirect` rejects `/<tab>/evil.com`, backslashes and control characters and checks the resulting origin.
  - `getCookies` is `POST` and answers `Cache-Control: no-store`; `Secure` only in production. The cookie input
    schemas stay as in the boilerplate (no name allowlist, by decision).
  - Cookie changes are tracked per request so a second read in one render does not refresh again.
  - README and `instruction.md` document it, including `403` for forbidden APIs. Tests: redirect and the server cookie
    helper.

## Out of scope

- Admin pages for users and roles management (the API exists in `go-echo-auth`; pages can be a later plan).
- OAuth2 in the fullstack template.
- Implementing the `src/setup/node.ts` handler (package name replacement).
