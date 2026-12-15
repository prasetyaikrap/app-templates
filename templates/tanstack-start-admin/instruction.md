# AI Agent Instructions

Rules for AI coding agents working in this codebase. Read this before writing code; read `README.md` for the full
explanations and examples it points to.

## Stack

React 19 + TypeScript on **TanStack Start** (SSR, server functions, Vite 8, Nitro), **TanStack Router** (file-based),
**TanStack Query**, **TanStack Table v9**, **Chakra UI v3**, **lucide-react** icons, **React Hook Form + Zod**,
**Tiptap**, **zustand**, **socket.io-client**, **ts-pattern**, **i18next**. Runtime and package manager: **Bun**.
Lint/format: **Biome**. Tests: **Vitest** + Testing Library (jsdom).

## Commands

| Command | When |
|---|---|
| `bun install` | After changing `package.json` (use `bun add`, never npm/yarn/pnpm) |
| `bun run dev` | Dev server on :3000; also regenerates `src/routeTree.gen.ts` after route changes |
| `bunx tsc --noEmit` | Type-check |
| `bun run test` | Vitest |
| `bun run check` | Biome lint + format + import order (`bunx biome check --write <files>` to fix) |

Before finishing a task: type-check, run the tests, and run Biome on the files you touched.

## Golden rules

1. **Reuse before writing.** Look in the catalogs below (components, hooks, utils) before creating anything. Extend an
   existing piece with a prop rather than copying it.
2. **Components never call `fetch`.** Data goes component → data hook → data provider → `RestClient` → API.
3. **Server data lives in TanStack Query** (the data hooks). Client-only state goes in zustand (`src/stores`).
   Never put per-user data in a global store: the server shares module-level stores between requests.
4. **Keep the API envelope**: `{ code, message, data, metadata }`, lists with `metadata.total_count`, errors as `ApiError`
   (`code`, `message`, `error`, `requestId`). Don't invent other response shapes.
5. **Permissions go through the RBAC provider** (`can` / `canAny` / `canAll` / `checkRouteAccess` / `<HasPermission>`),
   with values from `APP_PERMISSION`. Never compare permission strings by hand or read `userInfo.access` directly.
6. **Don't edit generated or vendored files**: `src/routeTree.gen.ts`.
7. **Ask instead of guessing** when a requirement is unclear; don't invent features beyond the task.

## Project structure — where things go

```
src/
├── routes/                    File-based routes. __root.tsx = document shell + AppProviders
│   ├── _app/                  Pathless layout: auth check + AdminLayout. Authenticated pages go here
│   └── <feature>/             Route-local code in components/ utils/ hooks/ types/ schema/ constants/ (not routes)
├── router.tsx                 Router options (pending component, preload)
├── components/
│   ├── ui/                    Generic Chakra-based UI pieces
│   ├── forms/                 React Hook Form fields (FormXxx)
│   ├── table/                 Table + filters + sorter (with useTable)
│   ├── cell/                  Table cell renderers
│   ├── layouts/               App shell, page layout, permission gates
│   └── showcase/              Demo page at "/" — reference only, deleted in real projects
├── configs/                   envs, cookies, constants (Z_INDEX_LEVEL), metadata, permissions, mock-user
├── contexts/resource-provider Exposes auth/data/rbac/menu providers (useResourceContext)
├── hooks/                     Shared hooks (useXxx.ts)
├── providers/
│   ├── data/                  One data provider per API (+ api/<name>-schema.ts contracts, api/type.ts)
│   ├── rest-client/           Typed fetch client (contract())
│   ├── authentications/       AuthProvider (OAuth2 from the browser; mock mode) and its session helpers
│   ├── rbac/                  RBACProvider (scoped permissions)
│   ├── menus/                 Sidebar menu definition
│   ├── socket/ zustand/ i18n/ tanstack-query/
├── stores/                    zustand store modules
├── types/                     Shared types (core.ts, pagination, metadata); re-exported from @/types
├── utils/                     index.ts exports common/ (browser-safe helpers, tests next to them); server/ holds *.server.ts
│                              (server only, its own index.ts, imported only by server code)
└── test/                      Test setup and render helpers
```

Placement rules:
- Used by one route only → next to the route (`src/routes/<feature>/components/...`).
  Used by two or more features → `src/components/<folder>` or `src/hooks` / `src/utils`.
- A domain feature with several components → `src/components/<feature>/`.
- A new API → contract in `providers/data/api/<name>-schema.ts`, types in `providers/data/api/type.ts`, provider in
  `providers/data/<name>-provider.ts`, registered in `providers/data/index.ts`.
- New env var → `configs/envs.ts` (browser-visible vars must start with `VITE_`), and document it in README.
- Code importing `node:*` modules, secrets, or `@tanstack/react-start/server` → a `*.server.ts` file in `utils/server/`, called only through a `createServerFn` (`utils/common/server-actions.ts`).

## Routing

- New page: a file in `src/routes`. Authenticated pages go under `src/routes/_app/` so they get the auth check (it
  redirects to `/login?redirect=…`) and `AdminLayout`. Account pages (`/login`, `/register`, ...) sit at the top level
  and use `AuthLayout`.
- Route guard in `beforeLoad`: build the scope, check access, return the scope:
  ```ts
  beforeLoad: ({ context, params, location }) => {
  	const rbacScope: RBACScope = { [RBAC_SCOPE.ORG]: "org-1", [RBAC_SCOPE.PROJECT]: params.projectId };
  	new RBACProvider({ userInfo: context.authState.user ?? null, params: rbacScope }).checkRouteAccess({
  		permissions: [APP_PERMISSION.PROJECT_VIEW],
  		location,
  	});
  	return { rbacScope };
  },
  ```
  Return the **full** scope (parent scopes included); a route without `rbacScope` only gets `access.global`.
- Page shell per route: `staticData: { layout: "fullscreen" }` to drop the admin layout, `staticData: { appGroup }` to
  pick the menu group. Add new groups to the `AppGroup` type in `types/core.ts`.
- Read route params/context with the route's own `Route.useParams()` / `Route.useRouteContext()`; use
  `useRouteContext()` (`@/hooks/useRouteContext`) only in shared components.

## Pages and UI

- Every page: `PageLayout` (title, subtitle, actions, `loading`) with `PageSection`s inside. Don't hand-roll page headers.
- Use Chakra UI v3 components and style props; no CSS files or CSS-in-JS beyond Chakra. Use semantic tokens
  (`bg.subtle`, `fg.muted`, `border`) so dark mode works; the accent palette is `teal`.
- z-index values come from `Z_INDEX_LEVEL` (`configs/constants.ts`), never literals.
- Icons: `lucide-react`; check `components/icons/icons.tsx` before adding a custom SVG.
- Overlays (menus, dialogs, popovers) render inside `PortalWrapper`.
- Feedback: `toaster` for messages, `showErrorToast(error, fallbackMessage)` for API errors, `ConfirmDialog` before
  destructive actions, `EmptyStateComponent` for empty lists, skeletons (`LoadingGridCard`, `loading` props) while loading.
- User-facing text through i18n (`useTranslation`, `public/locales/{en,id}/common.json`) when the project is translated.

### Component catalog

| Need | Use |
|---|---|
| Search box | `ui/search-input` `SearchInput` (debounced `onSearch`, clearable) |
| Single-choice pill filter | `ui/filter-chips` `FilterChips`; for a table column, `table/filter-chips` `TableFilterChips` |
| Confirm an action | `ui/confirm-dialog` `ConfirmDialog` |
| Render markdown / rich content | `ui/markdown-preview` `MarkdownPreview` (clamped preview), `ui/prose` `Prose` |
| Rich text editing | `forms/form-rich-text` `FormRichText` in forms; `ui/rich-text-editor` otherwise |
| Avatar, tag, tooltip, empty state, file upload | `ui/avatar`, `ui/tag`, `ui/tooltip`, `ui/empty-state`, `ui/file-upload` |
| Form fields | `forms/form-*`: Input (`transform`), TextArea, Number, Select, Combobox, Checkbox, Daypicker, RichText |
| Data table | `table` `Table` + `useTable`; `variant="plain"` for a light table, `hidePagination` for short lists |
| Table cells | `cell/*`: TextCell, NumberCell, DateCell, RelativeTimeCell, FileSizeCell, BadgeCell, LinkCell, UserCell, ActionsCell |
| Page shell | `layouts/page-layout`, `layouts/page-section`, `layouts/admin-layout` |
| Permission gate | `layouts/has-permission` `HasPermission`; `layouts/can-access` `CanAccess can={boolean}` for non-permission conditions |

## Data layer

- Hooks: `useList`, `useInfiniteList`, `useOne`, `useCreate`, `useUpdate`, `useDelete`, `useTable`, `useSSEventStream`.
  Pass `dataProviderName` when not `"default"`, and a `resource` key defined in the provider.
- Cursor-paged lists use `useInfiniteList` with `meta: { paginationMode: "cursor" }`: it follows
  `metadata.next_cursor` and sends it to the provider as `meta.cursor`. There is no separate infinite hook for one record.
- Server functions use `createServerFn(...).validator(...)` (the API of the installed TanStack Start version).
- A provider method maps resources with `ts-pattern` `match({ resource })…otherwise(() => Promise.reject(
  responseError(resourceNotFoundError)))`, and wraps calls with `.then(responseOk | responsesOk).catch(responseError)`.
  Copy `mock-provider.ts` / `showcase-provider.ts` as the starting point.
- Every route of a contract has Zod schemas for params/query/payload/response; add the response types to
  `providers/data/api/type.ts`.
- After a mutation, refresh with `invalidateResources(queryClient, [...resources])`; use `refreshResources` when a route
  loader reads the data with `ensureQueryData`.
- Mutations show errors with `onError: (error) => showErrorToast(error, "…")`.

## Auth and permissions

- Auth is OAuth2 against `go-echo-auth`, called from the browser. Tokens live in httpOnly cookies, written and read only
  through the cookie server functions (`setCookies`, `getCookies`, `deleteCookies` from `@/utils`); never use `document.cookie`
  for them. `providers/authentications/session.ts` owns PKCE, `storeTokens`, `refreshSession`,
  `getAccessToken` and `revokeSession`; `AuthProvider` (`index.ts`) uses it. Any new login path (SSO) must end in
  `storeTokens`. Refresh tokens rotate: read the refresh cookie right before refreshing and never keep it in memory;
  share one refresh between simultaneous calls (`newSingleFlight`) but let every caller store the tokens.
- The cookie server functions are `POST` and keep the boilerplate's input checks (no cookie name allowlist). The server
  sets `httpOnly` and `path` (`Secure` only in production).
  `utils/server/helper.server.ts` tracks cookie changes per request so reads after a refresh see the new tokens.
- Use `403` for "not allowed" in APIs: the global handler treats any `401` as an ended session and redirects to `/login`.
- `/oauth/token` and `/oauth/revoke` go through arctic (`OAuth2Client`), not `RestClient`: they are form-encoded and
  `/oauth/token` answers an RFC 6749 body. `/oauth/authorize` and `/auth/*` use `RestClient` (`auth-schema.ts`).
- The `_app` route guard caches the identity for 60 seconds (`AUTH_IDENTITY_QUERY_KEY`); anything that ends the session
  must call `queryClient.clear()` (`useLogout`, the login page and the global 401 handler in
  `providers/tanstack-query/root-provider.tsx` do). Use `useLogout` for any new logout button.
- User-facing text of the account pages is in `public/locales/<lang>/common.json` under `auth`; add every new key to
  `en` and `id` (`src/test/locales.test.ts` checks it).
- A data provider that calls an API needing the user's token adds `authRequestInterceptor` and
  `authResponseInterceptor` (`providers/data/interceptors.ts`) to its `RestClient`.
- `VITE_APP_USE_MOCK=true` is mock mode: `AuthProvider` returns mock results and `MOCK_USER`. Keep it working when you
  change `AuthProvider`.
- Env: `VITE_APP_AUTH_SERVICE_HOST`, `VITE_APP_OAUTH_CLIENT_ID` (default `web`) and
  `VITE_APP_REFRESH_TOKEN_TTL_SECONDS` (match `go-echo-auth`). `go-echo-auth` needs this app's origin in
  `allowed_origins`.
- `UserInfo.access = { global?: string[]; scopes?: { [scope]: { [id]: string[] } } }`. Permissions in effect =
  `global` + those of every active scope.
- Add permissions to `APP_PERMISSION` and scope names to `RBAC_SCOPE` (`configs/permissions`); values must match the
  backend. `APP_PERMISSION` already lists go-echo-auth's catalog keys (global) plus demo scoped ones; a scope type must
  also be registered in go-echo-auth's `SCOPE_TYPES`. Use the constants everywhere, never string literals.
- In components: `const { rbacProvider } = usePermission(); rbacProvider.can(APP_PERMISSION.X)`, or `<HasPermission>`.
  An empty permission list never grants.
- Menu items (`providers/menus`) take `permissions: AppPermission[]`; they're checked in the current route's scope.

## Hooks and utilities catalog

| Need | Use |
|---|---|
| Debounce | `debounce` (`utils/common/general`) |
| Copy to clipboard | `copyText` (returns false instead of throwing) |
| Dates / sizes / mime | `formatDate`, `formatRelativeTime`, `formatFileSize`, `isImageMimeType`, `isPreviewableMimeType` |
| Reduced motion | `prefersReducedMotion` |
| Reveal on scroll | `useInView` |
| Stream text smoothly | `useRevealedText` |
| Image loading / authed blobs | `useImage` / `loadImage`, `useBlobUrl` |
| Copy/paste handlers, keyboard shortcuts | `useClipboardEvents`, `isTyping(event.target)` |
| Autosave | `createAutosave` (`utils/common/autosave`) |
| Text diff | `diffText`, `summarizeDiff`, `hasChanges` (`utils/common/text-diff`) |
| Element size, refs, first render | `useResizeObserver`, `useRefsState`, `useIsFirstRender` |
| Realtime | `useSocket`, `useSocketListener`, `useSocketEvent` |
| Client state | `createGlobalStore` / `createContextStore` (`providers/zustand`), modules in `src/stores` |
| Session (cookies, PKCE, refresh) | `providers/authentications/session.ts`: httpOnly access/refresh cookies through the cookie server functions, single-flight refresh |
| Link previews (server) | `getLinkMetadata` (no sign-in needed; SSRF-guarded) |

## Code style

- Biome: **tabs**, double quotes, imports sorted (`organizeImports`). Write imports already sorted; run
  `bunx biome check --write` on touched files.
- `import type` for type-only imports. Import from `src` with `@/`.
- File names: kebab-case (`form-input.tsx`); hooks `useSomething.ts`; server-only `*.server.ts`; tests `*.test.ts(x)`
  next to the file.
- Comments: one short comment on a declaration (type, function, component, constant) explaining why or how to use it.
  No comments on fields, props or inline lines unless something is genuinely surprising.
- Write configuration and constant objects out in full; don't build one by spreading another. Reuse logic through
  functions, not shared object fragments.
- Typed props with a `type XxxProps = {…}`; named exports for components (default export only where the file already
  uses one, e.g. layouts).
- No `any` unless a library forces it; prefer `unknown` and narrowing.

## Testing

- Put tests next to the code. Pure helpers and providers (RBAC, autosave, text-diff) get unit tests; components get
  Testing Library tests rendered with `renderWithChakra` (`src/test/render.tsx`), hooks with `renderHook` +
  `ChakraWrapper` when they need the theme.
- Route pages are tested in `src/test/pages` (a test file inside `src/routes` would become a route), using
  `src/test/router-mock.tsx` and `renderPage`.
- Never import the app's `vite.config.ts` plugins into tests (see `vitest.config.ts`).

## Starting a real project from the boilerplate

1. Delete `src/components/showcase`, `src/providers/data/showcase-provider.ts` (and its entry in `providers/data/index.ts`),
   and replace `src/routes/index.tsx`.
2. Replace the demo routes in `src/routes/_app/`, the demo menus, `configs/mock-user.ts`, and the example
   `APP_PERMISSION` / `RBAC_SCOPE` values.
3. Register this app as an OAuth client in `go-echo-auth` and set `VITE_APP_AUTH_SERVICE_HOST` / `VITE_APP_OAUTH_CLIENT_ID`.
