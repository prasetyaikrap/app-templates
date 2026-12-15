# TanStack Start Admin

An admin-panel starter built on **TanStack Start**: server-side rendering, a typed data layer for REST APIs, an admin layout with scoped permissions and menus, and OAuth2 login against [`go-echo-auth`](../go-echo-auth) done on the server.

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
| OAuth2 | [arctic](https://arcticjs.dev) (token exchange, refresh, revoke, PKCE verifier) |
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
│   │   └── _app/                     # Demo: layout route + dashboard, projects, settings, focus (delete per project)
│   ├── router.tsx                    # Router + TanStack Query SSR integration
│   ├── components/
│   │   ├── cell/                     # Table cell renderers (text, number, date, badge, link, user, actions)
│   │   ├── forms/                    # React Hook Form inputs (input, select, combobox, daypicker, ...)
│   │   ├── layouts/                  # App providers, admin layout, PageLayout/PageSection/PageSkeleton,
│   │   │                             # NavigationProgress, HasPermission, CanAccess, Authenticated
│   │   ├── table/                    # Data table built on TanStack Table (filters, sorting, pagination)
│   │   ├── showcase/                 # The page at `/`: examples of everything (delete for a real project)
│   │   └── ui/                       # Chakra-based UI pieces (toaster, search input, confirm dialog, filter chips, ...)
│   ├── configs/                      # envs, cookies, metadata, constants, permissions (APP_PERMISSION, RBAC_SCOPE), mock-user
│   ├── contexts/resource-provider/   # Exposes auth/data/menu/RBAC providers to components
│   ├── hooks/                        # useList, useOne, useCreate, useUpdate, useDelete, useTable,
│   │                                 # useInfiniteList, useSSEventStream, useSocket, useSocketListener,
│   │                                 # useRouteLayout, useAppGroup, useInView, useRevealedText, useImage, useBlobUrl, ...
│   ├── providers/
│   │   ├── rest-client/              # Typed fetch client built from route contracts
│   │   ├── data/                     # Data providers (one per API), interceptors, response handlers
│   │   │   └── api/                  # Zod schemas + route contracts per API
│   │   ├── authentications/          # AuthProvider (OAuth2 from the browser; MOCK_USER in mock mode), session helpers
│   │   ├── rbac/                     # Scoped permission checks for routes and components
│   │   ├── socket/                   # Shared socket.io connections (used by useSocket)
│   │   ├── zustand/                  # createGlobalStore, createContextStore
│   │   ├── menus/                    # Sidebar menu definition
│   │   ├── i18n/                     # i18next setup
│   │   └── tanstack-query/           # QueryClient + router context
│   ├── stores/                       # zustand store modules (ui-store, selection-store examples)
│   ├── types/                        # Shared types (ApiError, pagination, metadata, ...)
│   ├── utils/                        # common/ (API error helpers, metadata, form and redirect helpers, ...) and server/ (cookies, link metadata);
│   │                                 # queries (invalidateResources), autosave, text-diff, keyboard, general helpers
│   └── styles/
├── biome.json
├── vite.config.ts
└── tsconfig.json                     # Path alias: @/* → src/*
```

## Prerequisites

- [Bun](https://bun.sh/) 1.x
- A backend API (see [Backend API Contract](#backend-api-contract)). The default data provider points to a public mock API, so the app runs without one.

## Showcase

`bun run dev` opens a showcase page at `/` with a working example and the code of every component and feature: layouts, scoped permissions, forms, the data table, UI components, the data hooks and the local hooks and utilities. It needs no sign-in or backend: the data hooks run against an in-memory provider (`src/providers/data/showcase-provider.ts`, registered as `showcase`). The page lives in `src/components/showcase`; read it next to the demos. To start a real project, delete that folder, replace `src/routes/index.tsx`, and remove the `showcase` provider from `src/providers/data/index.ts` (plus `src/routes/_app` if you do not need the demo routes).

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

### Environment Variables

Set them in a `.env` file (all are optional). All variables are read in `src/configs/envs.ts`. Only `VITE_`-prefixed variables are exposed to the browser.

| Variable | Default | Description |
|---|---|---|
| `VITE_APP_ENV` | `development` | Environment name; enables i18n debug logs in development |
| `VITE_APP_HOST` | `http://localhost:3000` | Public URL of this app (used to load translations) |
| `VITE_APP_ID` | `TANSTACK-START-ADMIN` | Sent as `X-Client-Id` on every API request, and used to prefix cookie names. Must be allowed by the backend |
| `VITE_APP_VERSION` | `dev-environment-v0.0.0` | Sent as `X-Client-Version` |
| `VITE_APP_SOCKET_HOST` | `http://localhost:4000` | socket.io server URL for `useSocket` |
| `VITE_APP_USE_MOCK` | `false` | `true` = mock mode: `AuthProvider` returns mock results and `MOCK_USER`, no backend needed (see [Mock mode](#mock-mode)) |
| `VITE_APP_GOOGLE_ADSENSE_ACCOUNT` | — | Enables Google AdSense scripts when set |
| `VITE_APP_AUTH_SERVICE_HOST` | `http://localhost:4000` | Base URL of the authentication service, called by the browser (needs `allowed_origins`) |
| `VITE_APP_OAUTH_CLIENT_ID` | `web` | OAuth2 client ID sent to the authentication service (`client_id`); must exist in its OAuth clients file |
| `VITE_APP_REFRESH_TOKEN_TTL_SECONDS` | `2592000` (30 days) | Lifetime of the refresh token cookie; keep it equal to the refresh token lifetime of `go-echo-auth` |

## Architecture

The **router context** (`src/providers/tanstack-query/root-provider.tsx`, extended by routes' `beforeLoad`) carries request state: `queryClient`, `authState` (set by the `_app` layout route) and `rbacScope` (set by each route). `ResourceProvider` (`src/contexts/resource-provider`, mounted in `app-providers.tsx`) reads that context and exposes the providers to components through `useResourceContext()`:

```
router context (queryClient, authState, rbacScope)
        │
        ▼
ResourceProvider ─► authProvider    AuthProvider blueprint (login / check / logout / getIdentity ...)
                 ─► dataProvider    dataProviders from src/providers/data (default, showcase, ...)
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

A data provider maps generic operations (`getList`, `getOne`, `create`, `update`, `delete`, optional `stream`) to the API's routes. Use `mock-provider.ts` and `showcase-provider.ts` as references.

```ts
// src/providers/data/order-provider.ts
export function orderProvider(): DataProvider<ResourceKeys> {
	const client = new RestClient({ baseUrl: ENVS.APP_ORDER_SERVICE_HOST, routers: orderRouter });
	client.addRequestInterceptor(requestInterceptor);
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
	default: mockProvider(),
	orders: orderProvider(),
};
```

#### Calling an API that needs the user's token

Build its client with `authRequestInterceptor` and `authResponseInterceptor` (`providers/data/interceptors.ts`) instead of `requestInterceptor`:

```ts
const client = new RestClient({ baseUrl: ENVS.APP_ORDER_SERVICE_HOST, routers: orderRouter });
client.addRequestInterceptor(authRequestInterceptor);
client.addResponseInterceptor(authResponseInterceptor);
```

The request interceptor reads the access token through the `getCookies` server function and sends `Authorization: Bearer <token>`; when only the refresh cookie is left it renews the session first. The response interceptor renews the session once on a `401` and repeats the request. The browser calls the API directly, so the API must allow this app's origin (CORS).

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

`dataProviderName` defaults to `"default"`.

### 4. Refresh after a change

Query keys start with the hook name and `{ resource }`, so every query of a resource can be refreshed at once (`src/utils/common/queries.ts`):

```ts
await invalidateResources(queryClient, ["orderList", "orderDetail"]);
// When a route loader reads the data with ensureQueryData, also re-run the loaders:
await refreshResources(queryClient, router, ["orderDetail"]);
```

## Authentication

The admin template signs users in with the OAuth2 of [`go-echo-auth`](../go-echo-auth) (authorization code + PKCE, rotating refresh tokens). The browser talks to the auth service directly, and the tokens are kept in **httpOnly** cookies that are written and read through server functions (`getCookies`, `setCookies`, `deleteCookies` in `utils/common/server-actions.ts`), so `document.cookie` cannot see them. [`arctic`](https://arcticjs.dev) runs the token requests.

- **Login**: `login` creates a PKCE pair, calls `/oauth/authorize` (email, password, S256 challenge) through `RestClient`, then exchanges the code at `/oauth/token` with arctic and stores both tokens with `storeTokens` (`<app_id>_access_token`, `<app_id>_refresh_token`; `SameSite=Lax`, `Path=/`).
- **Refresh**: `authRequestInterceptor` adds `Authorization: Bearer <access cookie>`; when the access cookie has expired it refreshes first. `authResponseInterceptor` refreshes once on a `401` and repeats the request. The refresh cookie is read right before each refresh and calls made at the same time share one token request and each caller stores the new tokens in its own cookies. A rejected refresh token clears the cookies; a network or server error keeps them.
- **Session check**: `check` calls `/auth/me`; `getIdentity` maps it to `UserInfo` (`name` from `full_name`, `access` as `{ global, scopes }`).
- **Route guard**: `src/routes/_app/route.tsx` runs on every page change inside `_app` (TanStack Router never caches `beforeLoad`). It reads the identity with `queryClient.fetchQuery` and a 60 second cache (`AUTH_IDENTITY_STALE_TIME_MS` in `configs/constants.ts`), so page changes inside that time do not call `/auth/me`; a missing session is never cached. A session revoked on the server is noticed after the cache expires or on the next API call.
- **Expired session on a page**: every query and mutation error passes through the QueryClient in `providers/tanstack-query/root-provider.tsx`. A `401` that is still there after the token renewal clears the query cache and sends the user to `/login?redirect=<current page>` (set up in `src/router.tsx`).
- **Logout**: `logout` revokes the refresh token at `/oauth/revoke` and clears the cookies. The header button uses `useLogout`, which also empties the query cache so the next user sees none of the data, then opens `/login`.
- **Account pages**: `/login`, `/register`, `/forgot-password`, `/reset-password` and `/verify-email` (the last two read `?token=`, which the emails of `go-echo-auth` append). They honor `?redirect=` for same-site paths and default to `/dashboard`. A signed-in user who opens an account page is sent to the redirect target. `src/routes/_app/route.tsx` sends signed-out users to `/login?redirect=<current location>`.
- **Texts**: the account pages use the `auth.*` keys of `public/locales/<lang>/common.json` (`en` and `id`); a test checks that both files have the same keys and that every `translate("auth.…")` in the code exists.
- **Code map**: `providers/authentications` (`AuthProvider` in `index.ts`; PKCE, token cookies and refresh in `session.ts`; `mapper.ts`; `auth-guard.ts`), the interceptors in `providers/data/interceptors.ts`, and `providers/data/api/auth-schema.ts` (the `/oauth/authorize` and `/auth/*` contract).
- **SSO later**: any login path ends in `storeTokens(tokens)` (`session.ts`), so an external provider (for example arctic's Keycloak) only has to produce the tokens; storage, refresh and the interceptors stay the same.
- **Cookie server functions**: `getCookies`, `setCookies` and `deleteCookies` are `POST`. The server decides `httpOnly`, `path` and `secure` itself, and answers of `getCookies` carry `Cache-Control: no-store`. They do not restrict which cookie names a caller may use, the same as the boilerplate; add an allowlist if a page ever renders untrusted HTML.
- **Refreshed tokens**: a refresh writes the new tokens to the cookies right away (`storeTokens`). Reads later in the same server render still see the request's old `Cookie` header, so `utils/server/helper.server.ts` remembers the cookies written or removed during the request and reads them first; one render never refreshes twice. Requests already in flight with the old refresh token are covered by the 30 second rotation grace of `go-echo-auth`.
- **Secure cookies**: `Secure` is set only when `NODE_ENV` is `production`, so `http://localhost` works in development.
- **401 and 403**: the global handler treats every `401` that survives a token renewal as an ended session and sends the user to `/login`. APIs behind this app must answer `403` for "not allowed" and keep `401` for "not signed in".

### Mock mode

With `VITE_APP_USE_MOCK=true` the `AuthProvider` returns mock results and `getIdentity` returns `MOCK_USER` (`src/configs/mock-user.ts`), so the app runs without `go-echo-auth`. The account pages are reachable but do nothing real, and signed-in checks always pass. Mock mode keeps the demo routes under `src/routes/_app` working.

### Pairing with go-echo-auth

1. Add an OAuth client to its `oauth_clients.json` with the ID in `VITE_APP_OAUTH_CLIENT_ID` (default `web`), a public client with the `authorization_code` and `refresh_token` grants. Set its `verify_email_url` and `reset_password_url` to this app's `/verify-email` and `/reset-password`.
2. Add this app's origin (`VITE_APP_HOST`) to `allowed_origins`: the browser calls `/oauth/*` and `/auth/*` directly, so CORS applies. The server-side render also calls `/auth/me`, which needs no CORS.
3. Refresh tokens rotate, and the previous token only works for 30 seconds. Presenting an older token revokes the session, so the code always reads the refresh cookie right before refreshing.
4. `VITE_APP_AUTH_SERVICE_HOST` is the base URL of `go-echo-auth`, and `VITE_APP_ID` is sent as `X-Client-Id`.
5. The dashboard needs the `admin_dashboard_access` permission, which `go-echo-auth` grants to its admin roles.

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

See `src/routes/_app/` for a working demo.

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
| `utils/common/server-actions.ts` | Server functions: `setCookies`, `getCookies`, `deleteCookies` (httpOnly, used by the session) and `getLinkMetadata` |
| `utils/server/link-metadata.server.ts` + `utils/common/network-address.ts` | Server-only link preview fetch with SSRF guards (http/https only, private IPs blocked on every redirect, size and time caps). Open to signed-out users by design: it only reads public pages |

## Testing

- Vitest with jsdom; tests live next to the code as `*.test.ts(x)` (`bun run test`).
- `vitest.config.ts` is separate from `vite.config.ts` on purpose: the TanStack Start / Nitro plugins load a second copy of React in tests.
- Render components that use Chakra with `renderWithChakra` (`src/test/render.tsx`); pass `ChakraWrapper` as the `wrapper` of `renderHook`.
- `src/test/setup.ts` cleans up after each test.
- Route pages are tested in `src/test/pages` (not next to the route files, which the router would treat as routes): `src/test/router-mock.tsx` replaces `@tanstack/react-router` so a route's component renders on its own, and `renderPage` wraps it with a QueryClient and Chakra.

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

**Request headers** — sent automatically by the interceptors:

| Header | Value |
|---|---|
| `X-Client-Id` | `VITE_APP_ID` — must be in the backend's allowed client IDs |
| `X-Client-Version` | `VITE_APP_VERSION` |
| `Authorization` | `Bearer <access token>` — added by the server-side interceptor from the httpOnly cookie |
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
