# TanStack Start Fullstack

A fullstack starter built on **TanStack Start**: the React frontend plus its own backend in `src/services` (Drizzle ORM on PostgreSQL), with session-cookie authentication owned by the same server. It has no OAuth2 and no separate auth service: one app, one origin. For an admin panel that signs in against `go-echo-auth` use `tanstack-start-admin`; for a frontend with no backend use `tanstack-start`.

## Tech Stack

| Concern | Library |
|---|---|
| Framework | [TanStack Start](https://tanstack.com/start) (SSR, server functions) on [Vite](https://vite.dev/) + [Nitro](https://nitro.build/) |
| Routing | [TanStack Router](https://tanstack.com/router) — file-based |
| Data fetching | [TanStack Query](https://tanstack.com/query) with SSR integration |
| Tables | [TanStack Table](https://tanstack.com/table) (v9) |
| UI | [Chakra UI v3](https://chakra-ui.com/), [lucide-react](https://lucide.dev/) icons, `next-themes` (color mode) |
| Forms | [React Hook Form](https://react-hook-form.com/) + [Zod](https://zod.dev/); rich text with [Tiptap](https://tiptap.dev/) (`@tiptap/extension-placeholder` for placeholders) |
| Link previews | `metadata-scraper` (server only, see `utils/server/link-metadata.server.ts`) |
| API contracts | Zod schemas + a typed `RestClient` |
| i18n | [i18next](https://www.i18next.com/) (`en`, `id`) |
| Client state | [zustand](https://zustand.docs.pmnd.rs/) |
| Realtime | [socket.io-client](https://socket.io/) |
| Pattern matching | [ts-pattern](https://github.com/gvergnaud/ts-pattern) |
| Lint / format | [Biome](https://biomejs.dev/) |
| Tests | [Vitest](https://vitest.dev/) + Testing Library |
| Runtime / package manager | [Bun](https://bun.sh/) |

## Project Structure

```
.
├── public/
│   └── locales/{en,id}/common.json   # Translations, loaded over HTTP
├── src/
│   ├── routes/                       # File-based routes (__root.tsx = document shell + providers)
│   │   └── _app/                     # Layout route for signed-in pages (auth check + AdminLayout), with a minimal dashboard
│   ├── router.tsx                    # Router + TanStack Query SSR integration
│   ├── components/
│   │   ├── cell/                     # Table cell renderers (text, number, date, badge, link, user, actions)
│   │   ├── forms/                    # React Hook Form inputs (input, select, combobox, daypicker, ...)
│   │   ├── layouts/                  # App providers, admin layout, PageLayout/PageSection/PageSkeleton,
│   │   │                             # NavigationProgress, HasPermission, CanAccess, Authenticated
│   │   ├── table/                    # Data table built on TanStack Table (filters, sorting, pagination)
│   │   └── ui/                       # Chakra-based UI pieces (toaster, search input, confirm dialog, filter chips, ...)
│   ├── configs/                      # envs, cookies, metadata, constants, permissions (APP_PERMISSION, RBAC_SCOPE)
│   ├── contexts/resource-provider/   # Exposes auth/data/menu/RBAC providers to components
│   ├── hooks/                        # useList, useOne, useCreate, useUpdate, useDelete, useTable,
│   │                                 # useInfiniteList, useSSEventStream, useSocket, useSocketListener,
│   │                                 # useRouteLayout, useAppGroup, useInView, useRevealedText, useImage, useBlobUrl, ...
│   ├── providers/
│   │   ├── rest-client/              # Typed fetch client built from route contracts
│   │   ├── data/                     # Data providers (one per API), response handlers
│   │   │   └── api/                  # Zod schemas + route contracts per API
│   │   ├── authentications/          # AuthProvider (backed by src/services)
│   │   ├── rbac/                     # Scoped permission checks for routes and components
│   │   ├── socket/                   # Shared socket.io connections (used by useSocket)
│   │   ├── zustand/                  # createGlobalStore, createContextStore
│   │   ├── menus/                    # Sidebar menu definition
│   │   ├── i18n/                     # i18next setup
│   │   └── tanstack-query/           # QueryClient + router context
│   ├── stores/                       # zustand store modules (ui-store, selection-store examples)
│   ├── types/                        # Shared types (ApiError, pagination, metadata, ...)
│   ├── utils/                        # common/ (server functions, API error helpers, metadata,
│   │                                 # queries, autosave, text-diff, keyboard, general helpers) and server/ (*.server.ts)
│   └── styles/
├── biome.json
├── vite.config.ts
└── tsconfig.json                     # Path alias: @/* → src/*
```

## Prerequisites

- [Bun](https://bun.sh/) 1.x
- PostgreSQL, for the services module (see [Environment Variables](#environment-variables) and [Authentication](#authentication)). The Backend API Contract below applies when you add a data provider for an external API.

## Getting Started

```bash
bun install
bun run dev           # http://localhost:3000
```

### Scripts

| Command | Description |
|---|---|
| `bun run dev` | Start the dev server on port 3000 |
| `bun run build` | Production build |
| `bun run serve` | Preview the production build |
| `bun run test` | Run Vitest |
| `bun run lint` | Biome lint |
| `bun run format` | Biome format |
| `bun run check` | Biome lint + format + import sorting |
| `bun run db:generate` | Generate a SQL migration from `schema.ts` (never hand-write migrations) |
| `bun run db:migrate` | Apply migrations (uses `DATABASE_MIGRATION_DSN`) |
| `bun run db:seed` | Create or update the admin from `ADMIN_EMAIL` / `ADMIN_PASSWORD` (uses `DATABASE_MIGRATION_DSN`) |

### Environment Variables

Set them in a `.env` file (all are optional). All variables are read in `src/configs/envs.ts`. Only `VITE_`-prefixed variables are exposed to the browser.

| Variable | Default | Description |
|---|---|---|
| `VITE_APP_ENV` | `development` | Environment name; enables i18n debug logs in development |
| `VITE_APP_HOST` | `http://localhost:3000` | Public URL of this app (used to load translations) |
| `VITE_APP_ID` | `TANSTACK-START-FULLSTACK` | Sent as `X-Client-Id` on every API request, and used to prefix cookie names. Must be allowed by the backend |
| `VITE_APP_VERSION` | `dev-environment-v0.0.0` | Sent as `X-Client-Version` |
| `VITE_APP_SOCKET_HOST` | `http://localhost:4000` | socket.io server URL for `useSocket` |
| `VITE_APP_GOOGLE_ADSENSE_ACCOUNT` | — | Enables Google AdSense scripts when set |

#### Server variables

Read on the server only (`src/services/infrastructures/configurations/env.ts`), never exposed to the browser. See `.env_example`.

| Variable | Required | Default | Used by |
|---|---|---|---|
| `DATABASE_DSN` | yes | | The app. On Vercel use the Supabase **transaction pooler** (port 6543) |
| `DATABASE_POOL_MAX` | no | `5` | Pool size per instance. Raise it for Docker (e.g. `20`) |
| `CLIENT_IP_HEADER` | no | unset | Header holding the client IP, used by the login throttle: `x-forwarded-for` on Vercel, or the header your reverse proxy sets. Without it all clients share one `unknown` bucket |
| `NODE_ENV` | no | `development` | Cookie `secure` flag, and the admin password rule in the seed |
| `DATABASE_MIGRATION_DSN` | migrate / seed only | | `drizzle.config.ts` and the seed script. On Supabase use the **session pooler or direct** connection (port 5432). Not read by the app |
| `ADMIN_EMAIL` | seed only | | Seed script |
| `ADMIN_PASSWORD` | seed only | | Seed script. At least 12 characters when `NODE_ENV=production`, at most 72 bytes |

SSL is decided by the DSN (`sslmode`), not hardcoded.

## Architecture

The **router context** (`src/providers/tanstack-query/root-provider.tsx`, extended by routes' `beforeLoad`) carries request state: `queryClient`, `authState` (set by the `_app` layout route) and `rbacScope` (set by each route). `ResourceProvider` (`src/contexts/resource-provider`, mounted in `app-providers.tsx`) reads that context and exposes the providers to components through `useResourceContext()`:

```
router context (queryClient, authState, rbacScope)
        │
        ▼
ResourceProvider ─► authProvider    AuthProvider (login / check / logout / getIdentity)
                 ─► dataProvider    dataProviders from src/providers/data (app, ...)
                 ─► rbacProvider    RBACProvider for authState.user in the current rbacScope
                 ─► menuProvider    menus passed in by app-providers.tsx
```

Components reach them through hooks: `useAuthProvider`, `usePermission`, `useMenu`, `useUserIdentity`, and the data hooks.

Components never call `fetch` directly. They use the data hooks, which call a data provider, which calls a typed `RestClient`.

```
component ─► useList / useOne / useCreate / ... ─► dataProviders[name] ─► RestClient ─► API
```

## Data Layer

### 1. Describe the API with a contract

Each API has a contract of routes with Zod schemas (`src/providers/data/api/*-schema.ts`). The contract types every call's params, query, payload and response.

```ts
// src/providers/data/api/order-schema.ts
import z from "zod";
import { contract } from "@/providers/rest-client/handler";
import { schema as BaseSchema } from "./base";

const { BaseResponse, BaseResponses, BaseErrorResponse } = BaseSchema;

export const orderRouter = contract({
	orderList: {
		method: "GET",
		path: "/v1/orders",
		response: { 200: BaseResponses, 400: BaseErrorResponse, 500: BaseErrorResponse },
	},
	orderDetail: {
		method: "GET",
		path: "/v1/orders/:id",
		params: z.object({ id: z.string() }),
		response: { 200: BaseResponse, 404: BaseErrorResponse },
	},
});
```

`:id` in a path is replaced from `params`. A `FormData` payload is sent as multipart; anything else is sent as JSON.

### 2. Add a data provider

A data provider maps generic operations (`getList`, `getOne`, `create`, `update`, `delete`, optional `stream`) to the API's routes. Use `app-provider.ts` as the reference.

```ts
// src/providers/data/order-provider.ts
export function orderProvider(): DataProvider<ResourceKeys> {
	const client = new RestClient({ baseUrl: ENVS.APP_ORDER_SERVICE_HOST, routers: orderRouter });
	const service = client.init();

	return {
		getList: async ({ resource, filters, sorters, pagination, meta }) => {
			const query = generateParams(filters, sorters, pagination, {
				paginationMode: meta?.paginationMode,
				useQueryField: true, // filters as one JSON "queries" param — see Backend API Contract
			});
			return match({ resource })
				.with({ resource: "orderList" }, () =>
					service.orderList({ query }).then(responsesOk).catch(responseError),
				)
				.otherwise(() => Promise.reject(responseError(resourceNotFoundError)));
		},
		// getOne, create, update, delete follow the same pattern
	};
}
```

Then register it:

```ts
// src/providers/data/index.ts
export const dataProviders = {
	app: appProvider(),
	orders: orderProvider(),
};
```

### 3. Use it from components

```tsx
const { queryResult } = useList({
	dataProviderName: "orders",
	resource: "orderList",
	pagination: { currentPage: 1, pageSize: 20 },
	filters: [{ field: "status", value: "paid" }],
	sorters: [{ field: "created_at", order: "desc" }],
});

const createOrder = useCreate({
	dataProviderName: "orders",
	resource: "orderCreate",
	onError: (error) => showErrorToast(error),
});
```

| Hook | Use for |
|---|---|
| `useList` / `useInfiniteList` | Paginated lists (page, infinite or cursor mode) |
| `useTable` | A list wired to TanStack Table (sorting, filters, pagination state) |
| `useOne` | A single record |
| `useCreate` / `useUpdate` / `useDelete` | Mutations |
| `useSSEventStream` | Server-Sent Event streams (e.g. LLM responses) |

`dataProviderName` defaults to `"app"`.

### 4. Refresh after a change

Query keys start with the hook name and `{ resource }`, so every query of a resource can be refreshed at once (`src/utils/common/queries.ts`):

```ts
await invalidateResources(queryClient, ["orderList", "orderDetail"]);
// When a route loader reads the data with ensureQueryData, also re-run the loaders:
await refreshResources(queryClient, router, ["orderDetail"]);
```

## Authentication

The services module (`src/services`) owns authentication. There is one admin, seeded from the environment; there is no sign-up, forgot-password or change-password.

- **Login** is email + password (`login` service key). The session is a random 32-byte token in an **httpOnly** cookie (`<app_id>_session_id`, `SameSite=Lax`, `Secure` in production, 7 days, sliding: extended when less than 3.5 days remain). Only its SHA-256 is stored in `sessions`. There is no JWT and no refresh token.
- **Failed logins** are throttled per client IP: 5 failures in 15 minutes give a `429` until the window passes. Every failure returns the same message, and an unknown email takes as long as a wrong password. Failures older than the window are deleted whenever a new failure or a login is recorded.
- **Session end**: `useLogout` (`src/hooks/useLogout.ts`) ends the session, empties the query cache so the next user sees none of the data, and opens `/login`; a failed logout shows an error toast and keeps the user on the page. The login page also empties the cache. The `_app` route reads the profile once per page change (`getIdentity`).
- **Routes are protected by default.** Each service route has `access: "public" | "auth" | "admin"` (default `"auth"`); `dispatchRoute` returns `401` without a valid session and `403` when `admin` is required. Handlers of non-public routes receive the signed-in user as `auth`. Auth runs before input validation.
- **The admin comes from `ADMIN_EMAIL` / `ADMIN_PASSWORD`.** `bun run db:seed` creates the admin, or updates it when the email or password changed (which logs out all its sessions) or re-enables it if it was disabled. Both variables unset: the seed does nothing.
- `AuthProvider` (`src/providers/authentications`) calls the `login`, `logout` and `getProfile` service keys. `getIdentity` returns `access: { global: [], scopes: {} }` because permissions are not implemented: a page that uses `checkRouteAccess` redirects a signed-in admin to `/unauthorized`. The dashboard has no permission check for that reason; keep `checkRouteAccess` off the first real admin pages until permissions exist.
- `/login` (`src/routes/login.tsx`) accepts `?redirect=` only for same-site paths. `src/routes/_app/route.tsx` calls `check()` then `getIdentity()` in `beforeLoad` and redirects to `/login`.
- `components/layouts/authenticated.tsx` is the layout guard for authenticated pages.

### Database and deployment

- Schema: `src/services/infrastructures/databases/postgres/schema.ts`. Every table has row level security enabled with no policies, as a second layer in case Supabase's Data API is ever turned on.
- Change the schema, then `bun run db:generate` and review the SQL, then `bun run db:migrate`.

**Vercel + Supabase**

1. Environment variables: `DATABASE_DSN` (transaction pooler, port 6543), `DATABASE_MIGRATION_DSN` (session pooler or direct, port 5432), `DATABASE_POOL_MAX=5`, `CLIENT_IP_HEADER=x-forwarded-for`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `NODE_ENV=production`. The migration and admin variables must be available at **build time**.
2. Build command: `bun run db:migrate && bun run db:seed && bun run build`.
3. Once, in the Supabase dashboard: Project Settings → Data API → disable it. The app uses the raw database only; Supabase Auth is not used.
4. Use a **separate database for Preview** deployments, or unset the migration and admin variables there. Otherwise every preview build migrates and seeds the production database.
5. If the first deploy fails with `self-signed certificate in certificate chain`, add `?sslmode=require&uselibpqcompat=true` to the DSNs (encrypted, not verified). Record the DSN format that works for you here.

**Docker**: run `bun run db:migrate && bun run db:seed` in the entrypoint before starting the server. Set `DATABASE_POOL_MAX` higher (e.g. `20`) and `CLIENT_IP_HEADER` to the header your reverse proxy sets.

Local database: `docker compose --env-file .env -f tools/database.compose.yml up -d` (set `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` in `.env`).

## Error Handling

Every failed API call rejects with the same `ApiError` shape (`src/types/core.ts`):

```ts
type ApiError = {
	code: number;          // HTTP status
	message: string;       // safe to show to users
	data?: unknown;
	error?: { id: string; type: string; code: number; data?: unknown }; // backend error detail
	requestId?: string;    // X-Request-Id response header
};
```

Show it with `showErrorToast` (`src/utils/common/api-error.ts`). It displays the message plus an **Error ID** — the backend's error `id`, which matches the server log line, falling back to the request ID — so users can quote it to support:

```ts
useUpdate({ resource: "orderUpdate", onError: (error) => showErrorToast(error, "Could not save the order") });
```

## Streaming (Server-Sent Events)

`useSSEventStream` calls a data provider's `stream` method and dispatches each event to a handler by event name. Each event's `data:` lines are joined with `\n` and JSON-parsed; if parsing fails, the handler receives the raw string.

```tsx
const chat = useSSEventStream<ChatInput, { token: { token: string }; complete: string }>({
	dataProviderName: "agents",
	resource: "agentChat",
	events: {
		token: ({ token }) => appendToMessage(token),
		complete: () => markDone(),
		error: (error) => showErrorToast(error),
	},
});

chat.mutate({ message: "Hello" });
chat.abort(); // cancel the in-flight stream
```

## State Management (zustand)

Server data belongs in TanStack Query (the data hooks). Use [zustand](https://zustand.docs.pmnd.rs/) for client state, through the two helpers in `src/providers/zustand`. Store modules live in `src/stores/` — copy one of the examples to start a new one.

| Helper | Use for | Example |
|---|---|---|
| `createGlobalStore` | App-wide client state (UI preferences, feature flags). Optionally saved to `localStorage` / `sessionStorage` | `src/stores/ui-store.ts` — the admin sidebar's collapsed state, via `useSidebarCollapse` |
| `createContextStore` | State per user, page or component tree — anything that starts from server data | `src/stores/selection-store.ts` |

**Why two:** the app renders on the server, where a module-level store is shared by every request. Never put per-user data in a global store — use a context store, which is created once per provider (per request on the server).

**Global store:**

```ts
// src/stores/ui-store.ts
export const useUIStore = createGlobalStore<UIState>(
	(set) => ({
		sidebarCollapsed: false,
		toggleSidebar: (collapsed) =>
			set((state) => ({ sidebarCollapsed: collapsed ?? !state.sidebarCollapsed })),
	}),
	{ name: "ui", persist: { partialize: ({ sidebarCollapsed }) => ({ sidebarCollapsed }) } },
);

// in a component
const collapsed = useUIStore((state) => state.sidebarCollapsed);
const toggleSidebar = useUIStore((state) => state.toggleSidebar);
```

Persisted stores render their initial state on the server and on the first client render (so hydration matches), then load the saved state right after — `AppProviders` does this with `usePersistedStoresHydration()`. Updates made before that (e.g. in an effect on mount) are kept in memory but not written, so they never overwrite the saved state. Storage keys are prefixed with `VITE_APP_ID`. Change the saved shape by bumping `persist.version` and handling old data in `persist.migrate`.

**Context store:**

```tsx
// src/stores/selection-store.ts
export const selectionStore = createContextStore<SelectionState, { selectedIds?: string[] }>(
	"selection",
	({ selectedIds = [] }) => (set) => ({
		selectedIds,
		toggle: (id) => set((state) => ({ selectedIds: [...state.selectedIds, id] })),
	}),
);

// wrap the part of the tree that shares the state, with an initial value (e.g. from a loader)
<selectionStore.StoreProvider initialState={{ selectedIds: [] }}>
	<OrdersTable />
</selectionStore.StoreProvider>

// inside it
const selectedIds = selectionStore.useStore((state) => state.selectedIds);
```

**Tips:**

- Select only what a component needs (`useStore((state) => state.count)`) so it re-renders only when that changes.
- To select several fields at once, wrap the selector in `useShallow` (re-exported from `@/providers/zustand`): `useStore(useShallow((state) => ({ a: state.a, b: state.b })))`.
- Outside React (event handlers, socket listeners), use `useUIStore.getState()` / `.setState()`, or `selectionStore.useStoreApi()` for a context store.
- Stores appear in Redux DevTools in development.

## Realtime (socket.io)

`useSocket` opens a [socket.io](https://socket.io/) connection in the browser and shares it between every component that uses the same URL; it closes when the last one unmounts. `useSocketListener` dispatches a channel's `{ event, data }` messages to one typed handler per event, and `useSocketEvent` listens to a single event.

```tsx
type NotificationEvents = {
	order_created: { id: string };
	order_cancelled: { id: string; reason: string };
};

const { socket, isConnected, error } = useSocket(ENVS.APP_SOCKET_HOST, {
	auth: (cb) => cb({ token }), // sent on every (re)connect
});

useSocketListener<NotificationEvents>({
	socket,
	channel: "notification",
	handlers: {
		order_created: ({ id }) => refetchOrders(),
	},
});
```

- Handlers can be inline functions — they never cause a resubscribe.
- `socket` is `null` during SSR and until the connection opens; the listener hooks wait for it.
- Pass `enabled: false` to connect later (e.g. after login), and `key` to force a separate connection to the same URL.
- Messages in another shape (e.g. `{ type, payload }`) work with `getEvent` / `getData`.

## Permissions

Permissions are **scoped**. A user (`UserInfo.access`, type `UserAccess`) holds permissions everywhere (`global`) plus permissions inside a scope (`scopes[scopeName][scopeId]`), e.g. in one org or one project:

```ts
access: {
  global: [],
  scopes: { org: { "org-1": ["org_view"] }, project: { "project-1": ["project_view", "project_edit"] } },
}
```

- Define your permissions and scope names in `src/configs/permissions` (`APP_PERMISSION`, `RBAC_SCOPE`); values must match what your backend grants.
- A route activates scopes by ID in `beforeLoad` and returns them as `rbacScope` (the full merged object, e.g. org + project). The permissions in effect are `global` plus those of every active scope. A route with no `rbacScope` only gets `global`. `ResourceProvider` rebuilds the `RBACProvider` when `rbacScope` changes.
- Guard a route: `new RBACProvider({ userInfo: context.authState.user ?? null, params: rbacScope }).checkRouteAccess({ permissions: [...], mode: "any" | "all", location })`. It redirects to `/login` when signed out and `/unauthorized` when denied.
- Guard UI: `<HasPermission permissions={[...]} mode="all" fallback={...}>`, or `usePermission().rbacProvider.can(...)` / `canAny(...)` / `canAll(...)`. An empty list never grants. `<CanAccess can={boolean}>` is a plain boolean gate.
- Menu items take `permissions: AppPermission[]` (shown when the user holds at least one; none = always shown). They are checked against the scope of the **current** route, so gate scope-level items with an org-level permission.

## Menus

The sidebar menu is defined in `src/providers/menus/index.tsx` and passed to `ResourceProvider` as `menuProvider` in `app-providers.tsx`. A route picks its menu group with `staticData: { appGroup }` and its page shell with `staticData: { layout: "default" | "fullscreen" }` (`useAppGroup`, `useRouteLayout`).

## Pages & Layouts

- **Router defaults** (`src/router.tsx`): a route that takes more than 200 ms to load shows `PageSkeleton` (for at least 300 ms, so it doesn't flash). `NavigationProgress` shows a thin bar at the top while the router loads. Both are mounted globally.
- **Page shell**: build pages with `PageLayout` (title, subtitle, actions, `loading`) and group content with `PageSection` (titled card with description and actions). A route under `_app` renders inside `AdminLayout`; `staticData: { layout: "fullscreen" }` renders it alone (`useRouteLayout`).
- `UnauthorizedLayout` takes a `homePath` for its back button. `LoadingGridCard` is a skeleton grid for card lists.

## Components

Check these before writing a new component.

| Folder | What's there |
|---|---|
| `components/ui/` | `SearchInput` (debounced, clearable), `ConfirmDialog`, `FilterChips`, `MarkdownPreview`, `Prose`, `RichTextEditor`, `EmptyStateComponent`, `Avatar`, `Tag`, `Tooltip`, `toaster`, `FileUploadBtn`, `LanguageSelector`, `LoadingScreen`, `NotFoundLayout`, `PortalWrapper`, color mode |
| `components/forms/` | React Hook Form fields: `FormInput` (with `transform`, e.g. uppercase), `FormTextArea`, `FormNumber`, `FormSelect`, `FormCombobox`, `FormCheckbox`, `FormDaypicker`, `FormRichText` (HTML or Markdown value). Shared props in `forms/types.ts` |
| `components/table/` | `Table` with `useTable` (`variant="default" \| "plain"`, `hidePagination`), `Filters`, `TableFilterChips` (quick filter chips for one column), sorter, actions |
| `components/cell/` | Table cells: `TextCell`, `NumberCell`, `DateCell`, `RelativeTimeCell`, `FileSizeCell`, `BadgeCell`, `LinkCell`, `UserCell`, `ActionsCell` (⋮ menu, items hidden by permission) |
| `components/layouts/` | `AdminLayout`, `PageLayout`, `PageSection`, `PageSkeleton`, `NavigationProgress`, `HasPermission`, `CanAccess`, `Authenticated`, `UnauthorizedLayout` |

## Hooks & Utilities

Besides the data hooks:

| Hook | Use for |
|---|---|
| `useRouteLayout` / `useAppGroup` | The current route's `staticData.layout` / `staticData.appGroup` (deepest match wins) |
| `useInView` | Reveal-on-scroll; true at once with reduced motion or no IntersectionObserver |
| `useRevealedText` | Show streamed text at a steady pace (e.g. an LLM reply) |
| `useImage` / `loadImage` | Load an image once per `src`, shared; optional `resolve` for non-URL sources |
| `useBlobUrl` | Object URL for a blob fetched with auth headers, revoked automatically |
| `useClipboardEvents` | Window copy / cut / paste handlers that skip fields |
| `useRefsState` | Several element refs by key, as state |
| `useResizeObserver`, `useIsFirstRender`, `useSidebarCollapse` | Element size, first render, admin sidebar state |

| Utility | Contents |
|---|---|
| `utils/common/general.ts` | `debounce`, `copyText` (with fallback), `formatDate`, `formatRelativeTime`, `formatFileSize`, `isImageMimeType`, `isPreviewableMimeType`, `prefersReducedMotion`, `IntlNumberFormat`, `downloadBlobFile`, `convertToSlug` |
| `utils/common/api-error.ts` | `showErrorToast`, `getErrorReference` |
| `utils/common/queries.ts` | `invalidateResources`, `refreshResources` |
| `utils/common/autosave.ts` | `createAutosave`: debounced, one-at-a-time autosave queue with retry and conflict stop (no React) |
| `utils/common/text-diff.ts` | `diffText`, `summarizeDiff`, `hasChanges`: line diff for "what changed" views |
| `utils/common/keyboard.ts` | `isTyping(target)`: skip keyboard shortcuts while the user types |
| `utils/common/server-actions.ts` | Server functions: `setCookies`, `getCookies`, `deleteCookies`, `getLinkMetadata` |
| `utils/server/link-metadata.server.ts` + `utils/common/network-address.ts` | Server-only link preview fetch with SSRF guards (http/https only, private IPs blocked on every redirect, size and time caps). Open to signed-out users by design: it only reads public pages |

## Testing

- Vitest with jsdom; tests live next to the code as `*.test.ts(x)` (`bun run test`).
- `vitest.config.ts` is separate from `vite.config.ts` on purpose: the TanStack Start / Nitro plugins load a second copy of React in tests.
- Render components that use Chakra with `renderWithChakra` (`src/test/render.tsx`); pass `ChakraWrapper` as the `wrapper` of `renderHook`.
- `src/test/setup.ts` cleans up after each test.

## Internationalization

Translations live in `public/locales/<lang>/common.json` and are loaded over HTTP from `VITE_APP_HOST`. Supported languages are `en` (fallback) and `id`; the browser language is detected automatically. Use the `useTranslation` hook in components.

## Routing

Routes are files in `src/routes` (TanStack Router file-based routing); `src/routeTree.gen.ts` is generated — do not edit it. `src/routes/__root.tsx` renders the HTML document, metadata and app providers.

Folders or files inside `src/routes` named `components`, `utils`, `hooks`, `types`, `type`, `schema` or `constants` are **not** treated as routes (see `routeFileIgnorePattern` in `vite.config.ts`), so route-specific code can live next to its route:

```
src/routes/orders/
├── index.tsx          # /orders
├── $id.tsx            # /orders/:id
├── components/        # not a route
└── schema.ts          # not a route
```

## Backend API Contract

The frontend and backend are independent, but the data layer expects a REST API with these conventions (the same ones the companion Go Echo boilerplate uses):

**Request headers** — the contract expects:

| Header | Value |
|---|---|
| `X-Client-Id` | `VITE_APP_ID` — must be in the backend's allowed client IDs |
| `X-Client-Version` | `VITE_APP_VERSION` |
| `Authorization` | `Bearer <access token>` |
| `X-Renew-Token` | `true` — only on the token renew request |

The backend's CORS configuration must allow these headers and expose `X-Request-Id`.

**Responses:**

```jsonc
// Success
{ "code": 200, "message": "...", "data": { } }

// List
{ "code": 200, "message": "...", "data": [ ],
  "metadata": { "total_count": 120, "total_page": 6, "current_page": 1, "per_page": 20,
                "next_cursor": "…", "prev_cursor": "…" } }   // cursors only for cursor pagination

// Error
{ "code": 404, "message": "Order not found",
  "error": { "id": "e2f9…", "type": "NOTFOUND_ERROR", "code": 404, "data": null } }
```

**List query parameters** (built by `generateParams`):

| Parameter | Example | Meaning |
|---|---|---|
| `_page` | `2` | Page number |
| `_limit` | `20` | Page size |
| `_sort` | `-created_at,name` | Comma-separated fields; `-` prefix for descending |
| `queries` | `{"status":"paid"}` | Filters as one JSON object (when `useQueryField: true`); otherwise each filter is its own parameter |

**Streaming:** `text/event-stream` with `event:` names and JSON `data:` lines; an `error` event carries the error body above.

## Code Style

- Biome formats with tabs and sorts imports — run `bun run check` before committing.
- Import from `src` with the `@/` alias.
- Multi-word file names use kebab-case (`form-input.tsx`, `auth-provider.ts`); hooks use `useSomething.ts`.
- AI coding agents: see [`instruction.md`](instruction.md) for the rules to follow in this codebase.

## Author

**Prasetya Ikra Priyadi** — [mail@prasetyapriyadi.my.id](mailto:mail@prasetyapriyadi.my.id)
