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
│   └── layouts/               App shell, page layout, permission gates
├── configs/                   envs, cookies, constants (Z_INDEX_LEVEL), metadata, permissions
├── contexts/resource-provider Exposes auth/data/rbac/menu providers (useResourceContext)
├── hooks/                     Shared hooks (useXxx.ts)
├── providers/
│   ├── data/                  One data provider per API (+ api/<name>-schema.ts contracts, api/type.ts)
│   ├── rest-client/           Typed fetch client (contract())
│   ├── authentications/       AuthProvider (backed by src/services)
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
- Code importing `node:*` modules, secrets, or `@tanstack/react-start/server` → a `*.server.ts` file in `utils/server/` (or in the provider it belongs to, such as
  `providers/authentications`), called only through a `createServerFn` (`utils/common/server-actions.ts` for general ones).

## Routing

- New page: a file in `src/routes`. Authenticated pages go under `src/routes/_app/` so they get the auth check and
  `AdminLayout`.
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
  Pass `dataProviderName` when not `"app"`, and a `resource` key defined in the provider.
- Cursor-paged lists use `useInfiniteList` with `meta: { paginationMode: "cursor" }`: it follows
  `metadata.next_cursor` and sends it to the provider as `meta.cursor`. There is no separate infinite hook for one record.
- Server functions use `createServerFn(...).validator(...)` (the API of the installed TanStack Start version).
- A provider method maps resources with `ts-pattern` `match({ resource })…otherwise(() => Promise.reject(
  responseError(resourceNotFoundError)))`, and wraps calls with `.then(responseOk | responsesOk).catch(responseError)`.
  Copy `app-provider.ts` as the starting point.
- Every route of a contract has Zod schemas for params/query/payload/response; add the response types to
  `providers/data/api/type.ts`.
- After a mutation, refresh with `invalidateResources(queryClient, [...resources])`; use `refreshResources` when a route
  loader reads the data with `ensureQueryData`.
- Mutations show errors with `onError: (error) => showErrorToast(error, "…")`.

## Services module (`src/services`)

Layering: `interfaces → applications → infrastructures → commons`.

- `commons/models`: types, Zod schemas, **all constants** (TTLs, limits, cookie options) and, in `errors.ts`, **all error
  messages**. Input validation and normalization live in schemas here, not in usecases. Constants means fixed values
  (TTLs, limits, cookie options). A list's allowed filters and sorts (`defineQueries`) are business rules and stay in the
  usecase.
- `commons/utils`: stateless helpers (exceptions, queries, small pure functions).
- `infrastructures/repositories/<module>/`: data access only, no business logic and no constants. `repository.ts` holds
  the one `new<Module>Repository` with every data-access method the usecase calls. Helper functions go in their own file
  in the same folder (`helpers.ts`). Method names say what they touch (`findUserByEmail`, `createSession`).
- `applications/usecases/<module>/`: business logic only. `usecase.ts` holds the one `new<Module>Usecase` with every method
  the handlers call (the injected API of the module). The logic those methods share goes in `helpers.ts` in the same folder,
  as functions that take their dependencies as arguments. A usecase and its helpers import only `commons/models`,
  `commons/utils`, and **types** of their injected dependencies. They call dependencies through the object they receive,
  never by importing their functions.
- `interfaces/<module>/`: `handler.ts` and `route.ts`. Routes declare `access` (default `"auth"`).
- `interfaces/middlewares/<module>/handler.ts`: request-level work that runs before a route handler.
  `authentications` verifies the session cookie; `container.ts` hands it to `dispatchRoute`.
- File names inside a module folder drop the module prefix. Tests sit next to the code (`usecase.test.ts`).

## Auth and permissions

- `AuthProvider` (`providers/authentications`) calls the services module (`login`, `logout`, `getProfile`). The session is
  an httpOnly cookie handled on the server. Service routes are protected by default (`access: "public" | "auth" | "admin"`).
  `getIdentity` returns `UserInfo` with empty `access` until permissions are implemented. Anything that ends or switches
  the session must call `queryClient.clear()` (`useLogout` and the login page do); use `useLogout` for any logout button.
- `UserInfo.access = { global?: string[]; scopes?: { [scope]: { [id]: string[] } } }`. Permissions in effect =
  `global` + those of every active scope.
- Add permissions to `APP_PERMISSION` and scope names to `RBAC_SCOPE` (`configs/permissions`); values must match the
  backend. Use the constants everywhere, never string literals.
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
| Cookies (server) | `setCookies`, `getCookies`, `deleteCookies` (`serverActions.*` from `@/utils`, in `utils/common/server-actions`) with `COOKIES` names |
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
- Never import the app's `vite.config.ts` plugins into tests (see `vitest.config.ts`).

## Starting a real project from the boilerplate

1. Replace the example `APP_PERMISSION` / `RBAC_SCOPE` values in `configs/permissions` with the project's own.
2. Fill in `access` in `AuthProvider.getIdentity` once permissions exist (`/login` and `AuthProvider` are already wired).
3. Add pages under `src/routes/_app/` and entries in `providers/menus/index.tsx`.
