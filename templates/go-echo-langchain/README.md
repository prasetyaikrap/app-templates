# Go Echo Auth Boilerplate
#### Scoped roles

Roles can also be granted inside one resource (a workspace, a project, ...). The template registers no scope type, so `access.scopes` is `{}` until you add one to `SCOPE_TYPES` in `commons/constants/role_permissions.go`; a scope id is an opaque string your project owns. A permission has a `ScopeType` (`global` = global roles only, `T` = global roles and roles of scope `T`), a role has a `ScopeType` (default `global`), and a role is given to a user with `PUT /admin/users/:id/roles` and `{"scope_type": "workspace", "scope_id": "w1", "role_ids": [...]}`, which replaces the roles of that one scope only (`[]` removes the user from it). Protect a route with `authMw.RequireScopedPermission("workspace", "workspace_id", "permission_key")`: it checks the global permissions plus the ones in the scope named by the route param. `GET /auth/me` returns:

```json
"access": {
  "global": ["user_management_access"],
  "scopes": { "workspace": { "w1": ["workspace_read"] } }
}
```

Effective permissions inside a scope are `global` plus `scopes[type][id]`. See `instruction.md` ("Scoped RBAC") for the full rules.


A production-ready starter template for building backend REST API services using **Go** and **Echo** framework, following Clean Architecture principles. It ships a standards-shaped **OAuth2** module: authorization code + PKCE, rotating refresh tokens, `client_credentials` for services, role-based access control, user accounts with email verification and password reset, and an admin API.

## Tech Stack

| Concern | Library |
|---|---|
| HTTP Framework | [Echo v4](https://echo.labstack.com/) |
| ORM | [GORM](https://gorm.io/) |
| Database | PostgreSQL (one or more databases) |
| Document Database | MongoDB via the [official Go driver v2](https://github.com/mongodb/mongo-go-driver) |
| Cache | Redis via [go-redis v9](https://github.com/redis/go-redis) |
| Message Broker | STOMP (ActiveMQ, RabbitMQ, Artemis) via [go-stomp v3](https://github.com/go-stomp/stomp) |
| Object Storage | Any S3-compatible storage (AWS S3, Cloudflare R2, MinIO) via [aws-sdk-go-v2](https://github.com/aws/aws-sdk-go-v2) |
| LLM | [LangChainGo](https://github.com/tmc/langchaingo) `llms.Model` — OpenAI (langchaingo's client), Claude (official [Anthropic Go SDK](https://github.com/anthropics/anthropic-sdk-go)), Gemini (official [Gen AI Go SDK](https://github.com/googleapis/go-genai)) and Ollama (its `/api/chat` HTTP API), all with native tool calling |
| Access tokens | [golang-jwt/jwt v5](https://github.com/golang-jwt/jwt) (HS256, `at+jwt`) and bcrypt |
| Validation | [go-playground/validator v10](https://github.com/go-playground/validator) |
| Logging | `log/slog` (JSON) |
| API Docs | [Swaggo](https://github.com/swaggo/swag) |
| Config | [godotenv](https://github.com/joho/godotenv) |

## Project Structure

```
.
├── main.go                          # Entry point — wires all layers together
├── go.mod
├── .env_example                     # Environment variable template
├── Dockerfile                       # Multi-stage build → distroless, non-root image
├── instruction.md                   # Conventions and architecture guide for AI agents
│
├── applications/
│   └── usecases/                    # Business logic layer (use cases)
│       ├── authentications/         # Verify access tokens and load a user's permissions (for the middlewares)
│       ├── oauth/                   # Authorize, token (code, refresh, client_credentials), revoke
│       ├── accounts/                # Register, verify email, password reset, /auth/me, break-glass superadmin sync
│       ├── admin/                   # Users and roles administration
│       └── system/handler.go        # System info use case
│
├── commons/
│   ├── models/                      # Shared data models and types
│   │   ├── databases.go             # GORM table structs
│   │   ├── oauth.go                 # Clients, token claims, OAuth requests and errors
│   │   ├── accounts.go              # Account requests/responses, user errors, password policy
│   │   ├── admin.go                 # Admin users and roles requests/responses and errors
│   │   ├── role_permissions.go      # PermissionDefinition, PermissionSet, UserAccess, role errors
│   │   ├── mailer.go                # Email message and template data
│   │   ├── configs.go               # All config structs (app, Postgres, Mongo, Redis, STOMP, S3, local storage, LLM)
│   │   ├── constant.go              # Global constants and shared errors
│   │   ├── message_broker.go        # BrokerMessage and BrokerMessageHandler (protocol-agnostic)
│   │   └── queries.go               # Query/filter/sort models
│   ├── constants/
│   │   └── role_permissions.go      # Permission catalog and system roles (synced to the database on startup)
│   └── utils/                       # Shared utility functions
│       ├── agents.go                # LLM prompt file loading and templating
│       ├── context.go               # context.Context helpers (request ID, token claims)
│       ├── exceptions.go            # Custom error types (ClientError, NotFoundError, etc.)
│       ├── general.go               # General helpers
│       ├── http.go                  # HTTP response helpers (SuccessResponse, ErrorResponse)
│       ├── message_broker.go        # Message payload encoding
│       └── queries.go               # GORM query builder helpers
│
├── docs/                            # Auto-generated Swagger docs (do not edit manually)
├── documentations/                  # Architecture guides (open the .html files in a browser)
│
├── files/
│   ├── agents/prompts/              # LLM prompt templates
│   ├── oauth_clients.example.json   # Template for the OAuth clients file (copy to oauth_clients.json)
│   └── emails/                      # Embedded email templates (verify_email, reset_password)
│
├── infrastructures/
│   ├── configurations/              # App config loading (env vars, logger)
│   │   ├── env.go                   # Reads and parses environment variables
│   │   ├── handler.go               # Configs struct (combines Envs + Logger)
│   │   └── logger.go                # Structured logger (slog)
│   ├── databases/
│   │   ├── handler.go               # DatabaseInstance — aggregates DB connections
│   │   ├── postgres/                # Generic PostgreSQL connection (GORM), reusable per database
│   │   ├── mongodb/                 # Generic MongoDB connection with index setup, reusable per database
│   │   └── redis/                   # Generic Redis connection with cache helpers, reusable per instance
│   ├── oauth_clients/               # Loads and validates the OAuth clients file; CORS origins come from it
│   ├── mailers/                     # Mailer interface with none, log and smtp drivers
│   ├── langchain/
│   │   ├── handler.go               # LLM initialization, selects provider from env
│   │   ├── providers/               # ollama, gemini, openai, anthropic
│   │   └── agents/                  # Agent (tool loop, multi-agent), Tool
│   ├── message_broker/
│   │   ├── handler.go               # MessageBroker interface + MessageBrokerInstance
│   │   └── stomp/                   # STOMP client with auto-reconnect, reusable per connection
│   ├── storages/
│   │   ├── handler.go               # StorageInstance — aggregates storage clients
│   │   ├── s3/                      # S3-compatible storage client (AWS S3, R2, MinIO), reusable per bucket
│   │   └── localstorage/            # Local filesystem storage, reusable per directory
│   ├── repositories/                # Data access layer, one folder per domain
│   │   ├── users/                   # Users
│   │   ├── oauth/                   # Sessions (refresh rotation) and authorization codes
│   │   ├── user_tokens/             # Email verification and password reset tokens (hashed)
│   │   ├── role_permissions/        # Permissions, roles, user roles
│   │   └── system/handler.go        # System info queries
│   └── security/
│       ├── password_hash.go         # bcrypt hashing and password policy
│       ├── token_manager.go         # Access token sign and verify (at+jwt)
│       ├── pkce.go                  # PKCE S256 verification
│       └── random.go                # Random tokens and token hashing
│
└── interfaces/
    ├── agents/
    │   ├── handler.go               # AgentTools — gathers every domain's tools, use cases injected
    │   └── system/                  # Example domain: agent tools (RegisterTools) calling SystemUsecase
    ├── startup/                     # Tasks run before serving (env superadmin sync)
    └── http/
        ├── api/
        │   ├── oauth/               # /oauth/authorize, /oauth/token, /oauth/revoke
        │   ├── accounts/            # /auth/*, including /auth/me/*
        │   ├── admin/               # /admin/* users and roles
        │   └── system/              # Example domain: system info endpoint
        │       ├── handler.go       # HTTP handler methods
        │       └── route.go         # Route registration (RegisterRoutes)
        ├── middlewares/
        │   ├── authentications/     # Bearer token, scope, verified email and permission middlewares
        │   ├── no_store/            # Cache-Control: no-store for the OAuth responses
        │   ├── rate_limit/          # Per-IP rate limit for the auth endpoints
        │   ├── logger/              # Request/response logging middleware
        │   └── request_context/     # Request ID and per-request timeout
        ├── ip_extractor/            # Client IP: the TCP peer, X-Forwarded-For only from TRUSTED_PROXIES
        └── validator/               # Custom Echo request validator
```

## Prerequisites

- Go **1.26** or later
- PostgreSQL database — or Docker / Podman to run the bundled `docker-compose.yml`
- Optional: MongoDB, Redis, a STOMP message broker, an S3-compatible bucket, and a writable directory for local storage, and an LLM provider — only needed when you use those features

## Getting Started

### 1. Clone the repository

```bash
git clone <repo-url>
cd go-echo-boilerplate
```

### 2. Install dependencies

```bash
go mod download
```

### 3. Start local services

`docker-compose.yml` runs the dependencies for local development (`podman compose` works the same). Postgres starts by default; the others are opt-in profiles:

```bash
docker compose up -d                                     # Postgres 18 (also creates app_test for database tests)
docker compose --profile mongo --profile redis up -d     # add MongoDB and Redis
docker compose --profile all up -d                       # everything: Postgres, MongoDB, Redis, RabbitMQ (STOMP)
docker compose --profile all down                        # stop (add -v to delete the data)
```

Credentials are fixed dev values that already match `.env_example`. If a port is taken, set `POSTGRES_PORT`, `MONGO_PORT`, `REDIS_PORT`, `STOMP_PORT` or `RABBITMQ_UI_PORT` in `.env` and update the matching DSN/URL. S3 is not included; use a real bucket or any S3-compatible server.

### 4. Configure environment variables

```bash
cp .env_example .env
```

Edit `.env` with your values. The minimum to start the server:

```env
# Application
PORT=3005
CLIENT_ID=GO_BOILERPLATE           # This service's own name (e.g. MongoDB app name)

# Auth (see "Authentication" below for everything else)
JWT_SECRET=local-dev-secret-change-me-at-least-32-bytes   # openssl rand -base64 48
OAUTH_CLIENTS_FILE=files/oauth_clients.json               # cp files/oauth_clients.example.json files/oauth_clients.json
SUPERADMIN_EMAIL=superadmin@example.com
SUPERADMIN_PASSWORD=change-me-please
MAILER=log                         # none, log or smtp

# Security
REQUEST_TIMEOUT=30                 # Seconds; deadline for each request (0 disables)
SHUTDOWN_TIMEOUT=10                # Seconds to wait for in-flight requests on shutdown
SERVER_READ_HEADER_TIMEOUT=10      # Seconds to receive request headers (slowloris protection)
TRUSTED_PROXIES=                   # Reverse proxies (CIDRs/IPs) whose X-Forwarded-For is trusted; empty trusts none
REQUEST_BODY_LIMIT=10M             # Max request body size (413 when exceeded); 0 disables it
# Optional connection timeouts, disabled unless set: SERVER_READ_TIMEOUT, SERVER_WRITE_TIMEOUT, SERVER_IDLE_TIMEOUT

# PostgreSQL
DB_DSN="host=localhost user=postgres password=postgres dbname=app port=5432 sslmode=disable TimeZone=UTC"
DB_MAX_CONN_IDLE=10
DB_MAX_CONN_IDLE_LIFETIME=30       # Minutes
DB_MAX_CONN=25
DB_MAX_CONN_LIFETIME=60            # Minutes
DB_LOG_LEVEL=info                  # silent | error | warn | info
DB_AUTO_MIGRATE=true               # Set to true to run GORM AutoMigrate on startup
```

Optional services:

```env
# MongoDB
MONGO_URI=mongodb://app:app@localhost:27017/?authSource=admin
MONGO_DATABASE=mydb
MONGO_AUTO_MIGRATE=true           # Create registered indexes on startup

# Redis
REDIS_URL=redis://localhost:6379/0 # rediss:// for TLS
REDIS_KEY_PREFIX=myservice:
REDIS_DEFAULT_TTL=60               # Minutes

# STOMP message broker (example: RabbitMQ with the STOMP plugin)
STOMP_ADDRESS=localhost:61613
STOMP_LOGIN=app
STOMP_PASSCODE=app
STOMP_HOST=/                       # Virtual host

# S3-compatible storage (example: Cloudflare R2)
S3_ENDPOINT=https://<account_id>.r2.cloudflarestorage.com
S3_REGION=auto
S3_ACCESS_KEY=...
S3_SECRET_ACCESS_KEY=...
S3_BUCKET_NAME=my-bucket
S3_PUBLIC_HOST=https://cdn.example.com


# LLM (leave LLM_PROVIDER empty to disable)
LLM_PROVIDER=anthropic             # ollama | gemini | openai | anthropic
LLM_MODEL=                         # empty: llama3.1 (ollama) / claude-opus-5-5 (anthropic)
LLM_API_KEY=...                    # gemini, openai, anthropic

```

`.env_example` lists every supported variable, and each field in `commons/models/configs.go` documents its env var, unit and default.

Before the first start, create the OAuth clients file: `cp files/oauth_clients.example.json files/oauth_clients.json`. The server refuses to start without it.

### 5. Run the server

```bash
go run main.go
```

The server starts on the port defined by `PORT` (default: `3005`).

### 6. Run the tests

```bash
go test ./...
```

Tests use only the standard library (`testing`, `httptest`) and need no database or broker.

### 7. Run with Docker

```bash
docker build -t go-echo-boilerplate .
docker run --rm -p 3005:3005 --env-file .env go-echo-boilerplate
```

The image is a static binary on `gcr.io/distroless/static` (no shell, ~47 MB) running as a non-root user (UID 65532). `.env` is excluded from the image by `.dockerignore` — pass configuration as environment variables at runtime. For multi-arch images use `docker buildx build --platform linux/amd64,linux/arm64 ...`.

## API Documentation

Swagger UI is available at:

```
http://localhost:3005/swagger/index.html
```

To regenerate Swagger docs after adding/modifying annotations:

```bash
swag init
```

## Key Endpoints

| Method | Path | Description | Auth Required |
|---|---|---|---|
| GET | `/healthz` | Liveness probe — process is up, checks no dependencies | None |
| GET | `/readyz` | Readiness probe — checks the database (and any registered dependency); `503` when one is down | None |
| GET | `/system` | Service info | None |
| POST | `/oauth/authorize` | Log in; returns a 60 s authorization code | None (client from `client_id`) |
| POST | `/oauth/token` | Exchange a code, rotate a refresh token, or `client_credentials` | Public client, or Basic for a confidential one |
| POST | `/oauth/revoke` | Revoke a refresh token (RFC 7009) | None |
| POST | `/auth/register` | Create an account (always the `member` role) | None |
| POST | `/auth/verify-email` | Verify the email address with the emailed token | None |
| POST | `/auth/verify-email/resend` | Send the verification email again | Bearer user token |
| POST | `/auth/password/forgot`, `/auth/password/reset` | Password reset by email | None |
| GET | `/auth/features` | Tells a frontend whether email flows are on | None |
| GET | `/auth/me` | Current user, roles and `access` (global and scoped permissions) | Bearer user token |
| PUT | `/auth/me/password` | Change password | Bearer user token |
| DELETE | `/auth/me/sessions` | Log out everywhere | Bearer user token |
| * | `/admin/users...`, `/admin/roles...`, `/admin/permissions` | Users and roles administration | Bearer + permission (see below) |

## Authentication

OAuth2 shaped like the standard, with one app-wide scope. Public clients (web, mobile) log in with the authorization code flow and PKCE; backend services use `client_credentials`. `/oauth/token` follows RFC 6749 (token fields at the top level, errors as `{"error": "invalid_grant", "error_description": "..."}`, plus the standard `code` and `message`). `/oauth/authorize` and `/oauth/revoke` use the standard response envelope.

### OAuth clients file

`OAUTH_CLIENTS_FILE` (default `files/oauth_clients.json`, git-ignored) lists every client. Start from `files/oauth_clients.example.json`. The file holds no secrets: a confidential client names the env var that holds its secret (`client_secret_env`, at least 32 bytes). The server fails at startup on any mistake in the file.

| Field | Meaning |
|---|---|
| `client_id`, `name` | Required, `client_id` is unique |
| `type` | `public` (default) or `confidential` |
| `grants` | Defaults: public `authorization_code` + `refresh_token`; confidential `client_credentials` |
| `allowed_origins` | Browser origins (`scheme://host[:port]`). The CORS allow list is the union over all clients. Empty everywhere allows no browser at all |
| `verify_email_url`, `reset_password_url` | Where the links in emails point (`?token=...` is appended); `https`, `http` or a mobile scheme |
| `refresh_token_ttl_minutes` | Refresh token and session lifetime; default 10080 (7 days) |
| `required_permission` | Logging in through this client needs the permission (for example `admin_dashboard_access` on the admin client) |
| `allowed_scopes` | Confidential clients only: the scopes a service may request |

To deploy it, bake the file into the image, mount it, or write it from a secret at start (it is excluded from the image by `.dockerignore`), and set `OAUTH_CLIENTS_FILE` to where it lands. Changing it needs a restart.

### Log in (authorization code + PKCE)

```bash
VERIFIER=$(openssl rand -base64 48 | tr '+/' '-_' | tr -d '=\n')
CHALLENGE=$(printf '%s' "$VERIFIER" | openssl dgst -sha256 -binary | openssl base64 -A | tr '+/' '-_' | tr -d '=')

curl -s localhost:3005/auth/register -H 'Content-Type: application/json' \
  -d '{"email":"jane@example.com","password":"correct horse battery","full_name":"Jane","client_id":"web"}'

CODE=$(curl -s localhost:3005/oauth/authorize -H 'Content-Type: application/json' \
  -d "{\"client_id\":\"web\",\"email\":\"jane@example.com\",\"password\":\"correct horse battery\",\"code_challenge\":\"$CHALLENGE\",\"code_challenge_method\":\"S256\"}" | jq -r .authorization_code)

curl -s localhost:3005/oauth/token -d grant_type=authorization_code -d client_id=web \
  -d code="$CODE" -d code_verifier="$VERIFIER"
```

The response has `access_token`, `refresh_token`, `token_type`, `expires_in`. With `MAILER=log` the verification link is printed in the server log. Then:

```bash
curl -s localhost:3005/auth/me -H "Authorization: Bearer $ACCESS"

curl -s localhost:3005/oauth/token -d grant_type=refresh_token -d client_id=web -d refresh_token="$REFRESH"

curl -s localhost:3005/oauth/token -u billing-service:"$BILLING_SERVICE_SECRET" -d grant_type=client_credentials -d scope=users:read
```

- Access tokens are short-lived JWTs (`ACCESS_TOKEN_TTL`, default 10 min, header `typ: at+jwt`) carrying `sub`, `client_id`, `sid`, `scope`, `email_verified`. They carry **no roles or permissions**: those are read from the database on every request that needs them, so a role change or suspension applies at once.
- Refresh tokens are opaque and stored hashed. Each refresh rotates the token; the previous one still works for 30 seconds (parallel tabs), and presenting it later revokes the whole session.
- Authorization codes live 60 seconds, work once, and are bound to the PKCE challenge.
- `client_credentials` returns an access token only, with scopes limited to the client's `allowed_scopes`. A service token never satisfies a user route, and a user token never satisfies a service scope.

### Roles and permissions

The permission catalog and the system roles live in code (`commons/constants/role_permissions.go`) and are synced to the database on every startup. System roles: `superadmin` and `admin` (every permission), `editor` (`admin_dashboard_access`), `member` (none, the default for new accounts). A user can hold several roles. Admins can create custom roles under `/admin/roles`, but only with permissions they hold themselves. Protect a route with `authMw.RequirePermission("permission_key")` (see `instruction.md`).

| Route | Permission |
|---|---|
| `GET /admin/users`, `GET /admin/users/:id` | `user_management_access` |
| `PATCH /admin/users/:id`, `POST /admin/users/:id/password-reset` | `user_management_modify` |
| `PUT /admin/users/:id/roles` | `user_management_assign_role` |
| `DELETE /admin/users/:id/sessions` | `user_management_revoke_sessions` |
| `GET /admin/permissions`, `GET /admin/roles[/:id]` | `rbac_access` |
| `POST`, `PATCH`, `DELETE /admin/roles` | `rbac_create`, `rbac_modify`, `rbac_delete` |

The last active admin cannot be demoted or suspended while no active superadmin exists, so the app can never lock itself out.

### Break-glass superadmin

`SUPERADMIN_EMAIL`, `SUPERADMIN_PASSWORD` and `SUPERADMIN_NAME` define an account that is synced on every startup. It is managed only through the environment: the API cannot edit, suspend, re-role or reset it, it is never emailed, and every login is logged at WARN as `break-glass superadmin login`. Unset `SUPERADMIN_EMAIL` to disable it; an empty `SUPERADMIN_PASSWORD` keeps the stored password. If a regular user already has that email, startup fails instead of merging the two.

### Email

`MAILER=none` (the default) turns email off: registration still works, `/auth/features` says so, and an admin password reset returns the link instead of sending it. `log` writes the emails, with their links, to the server log (local development). `smtp` uses `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_TLS` and `MAIL_FROM` (port 465 uses implicit TLS, otherwise STARTTLS). Sending is asynchronous, and `forgot` answers `202` whether or not the email exists.

### Rate limit

`/oauth/authorize`, `/oauth/token`, `/auth/register` and the email endpoints share one per-IP limit (`AUTH_RATE_LIMIT_PER_MINUTE`, default 10, `AUTH_RATE_LIMIT_BURST`, default 5; `0` disables it), answered with `429` and `Retry-After`. It is kept in memory **per instance**, so with N replicas the real limit is N times higher; put a limiter in front of it for a hard guarantee. The client IP is the direct peer's address, and `X-Forwarded-For` is ignored unless the peer is listed in `TRUSTED_PROXIES` (comma-separated CIDRs or IPs, empty by default). Behind a reverse proxy, or when a server such as the TanStack admin calls the API, set it to the proxy's address; otherwise every request shares the proxy's IP, and a client cannot spoof its own IP through the header either way.


## Context and Request Tracing

`echo.Context` (`c`) stays in handlers and middlewares. Everything below them receives Go's `context.Context` as the first parameter:

```go
// Handler — the only layer that sees echo.Context
func (h *OrdersHandler) GetOrders(c echo.Context) error {
    ctx := c.Request().Context()
    orders, err := h.ordersUsecase.GetOrders(ctx, c.QueryParam("status"))
    ...
}

// Repository — gets ctx, passes it to every I/O call
func (r *OrdersRepositories) GetOrders(ctx context.Context, status string) ([]models.Order, error) {
    claims, _ := utils.AccessTokenClaimsFromContext(ctx) // set by the auth middleware

    var orders []models.Order
    err := r.dbInstances.MainDB.WithContext(ctx).
        Where("user_id = ? AND status = ?", claims.Subject, status).
        Find(&orders).Error

    r.configs.Logger.InfoContext(ctx, "Orders loaded", "count", len(orders)) // includes request_id
    return orders, err
}
```

What the request `ctx` gives you:

- **Cancellation** — database, cache and broker calls stop when the client disconnects or `REQUEST_TIMEOUT` passes (the request returns 503).
- **Streaming (SSE)** — routes listed in `models.RequestTimeoutSkipPaths` have no deadline, so long LLM streams are not cut off by `REQUEST_TIMEOUT`. `utils.SuccessResponseSSEvent` JSON-encodes non-string data and keeps multi-line text intact; `utils.ErrorResponseSSEvent` sends the standard error body as JSON.
- **Request ID** — taken from the incoming `X-Request-Id` header or generated, returned in the response, added to every log line, and forwarded to STOMP consumers. One ID follows a request across services.
- **User claims** — `utils.AccessTokenClaimsFromContext(ctx)` on authenticated routes.

Connections that don't send their request headers within `SERVER_READ_HEADER_TIMEOUT` (default 10s) are closed. `SERVER_READ_TIMEOUT`, `SERVER_WRITE_TIMEOUT` and `SERVER_IDLE_TIMEOUT` are available but disabled by default — they are mostly needed when the service is exposed directly rather than behind a reverse proxy, and `SERVER_WRITE_TIMEOUT` cuts off streaming (SSE) responses.

On SIGINT/SIGTERM the server stops accepting requests and waits up to `SHUTDOWN_TIMEOUT` for in-flight ones before closing the database. See `instruction.md` for the full rules.

## Kubernetes

Probes, shutdown and image are set up for Kubernetes:

```yaml
spec:
  terminationGracePeriodSeconds: 30        # must be longer than SHUTDOWN_TIMEOUT (10s)
  containers:
    - name: api
      image: go-echo-boilerplate:latest
      ports:
        - containerPort: 3005
      envFrom:
        - secretRef: { name: api-env }       # PORT, CLIENT_ID, DB_DSN, ...
      securityContext:
        runAsNonRoot: true
        readOnlyRootFilesystem: true         # mount a volume at /app/storage if local storage is used
        allowPrivilegeEscalation: false
      livenessProbe:
        httpGet: { path: /healthz, port: 3005 }
        periodSeconds: 10
      readinessProbe:
        httpGet: { path: /readyz, port: 3005 }
        periodSeconds: 5
        timeoutSeconds: 2                    # the readiness checks are cancelled when this passes
      lifecycle:
        preStop:
          sleep: { seconds: 5 }              # let the Service stop routing before SIGTERM (Kubernetes 1.30+)
```

- **Liveness** never checks dependencies — a database outage should take pods out of rotation (readiness), not restart them.
- **Readiness** checks are registered in `main.go` (`health.NewHealthHandler`); add Redis, MongoDB, etc. when you wire them in.
- Probe paths are not written to the request log.
- Exit code is `0` after a graceful shutdown and `1` when the server fails, so Kubernetes restarts failed pods.

## Request Headers

| Header | Description |
|---|---|
| `X-Client-Version` | Optional — the client app version, allowed through CORS for the frontend |
| `Authorization` | `Bearer <access token>` for protected routes; `Basic <client_id:secret>` on `/oauth/token` for confidential clients |
| `X-Request-Id` | Optional — reused as the request ID for tracing; generated when absent and always returned in the response |

## Error Response Format

```json
{
  "code": 400,
  "message": "error description",
  "error": {
    "type": "CLIENT_ERROR",
    "code": 400,
    "data": null
  }
}
```

Error types: `CLIENT_ERROR`, `AUTHENTICATION_ERROR`, `AUTHORIZATION_ERROR`, `NOTFOUND_ERROR`, `INVARIANT_ERROR`, `INTERNALSERVER_ERROR`.

## Infrastructure Usage

### Multiple Postgres databases

Each database is one config plus one constructor call — no new package needed. For an extra `analytics` database:

```go
// commons/models/configs.go → ENVConfig
AnalyticsDB PostgresConfig

// infrastructures/configurations/env.go → reads ANALYTICS_DB_DSN, ANALYTICS_DB_MAX_CONN, ...
AnalyticsDB: GetPostgresEnvConfig("analytics", "ANALYTICS_DB_"),

// infrastructures/databases/handler.go → models are auto-migrated when ANALYTICS_DB_AUTO_MIGRATE=true
analyticsDB := postgres.NewPostgresInstance(configs, configs.Envs.AnalyticsDB, &models.Event{})
```

### MongoDB

MongoDB is not wired by default. Initialize one or more databases in `main.go`, registering the indexes each collection needs — they are created on startup when `MONGO_AUTO_MIGRATE=true`, like `DB_AUTO_MIGRATE` for Postgres:

```go
import (
    "go-serviceboilerplate/infrastructures/databases/mongodb"
    "go.mongodb.org/mongo-driver/v2/bson"
    "go.mongodb.org/mongo-driver/v2/mongo"
    "go.mongodb.org/mongo-driver/v2/mongo/options"
)

mainMongo := mongodb.NewMongoInstance(configs, configs.Envs.MainMongo,
    mongodb.CollectionIndexes{
        Collection: "users",
        Indexes: []mongo.IndexModel{
            {Keys: bson.D{{Key: "email", Value: 1}}, Options: options.Index().SetUnique(true)},
        },
    },
)
defer mainMongo.Close(context.Background())
```

Query with the official driver through `Collection`. Map documents with `bson` tags:

```go
type User struct {
    ID    bson.ObjectID `bson:"_id,omitempty"`
    Email string        `bson:"email"`
    Name  string        `bson:"name"`
}

users := mainMongo.Collection("users")

_, err := users.InsertOne(ctx, User{Email: "ana@example.com", Name: "Ana"})
if mongo.IsDuplicateKeyError(err) {
    // email already exists (unique index)
}

var user User
err = users.FindOne(ctx, bson.M{"email": "ana@example.com"}).Decode(&user)
if errors.Is(err, mongo.ErrNoDocuments) {
    // not found
}
```

Add another database with `GetMongoEnvConfig("audit", "AUDIT_MONGO_")`, the same way as Postgres and Redis. Each instance has its own connection pool, so two databases on the same server can also share one instance via `mainMongo.Client.Database("other")`.

### Redis cache

Redis is not wired by default, so the server starts without it. Initialize one or more instances in `main.go`:

```go
mainRedis := redis.NewRedisInstance(configs, configs.Envs.MainRedis)
defer mainRedis.Close()
```

```go
err := mainRedis.SaveCache(ctx, "user:1", user, 10*time.Minute) // ttl 0 → REDIS_DEFAULT_TTL

var cached models.User
err = mainRedis.GetCache(ctx, "user:1", &cached)
if errors.Is(err, models.ErrCacheMiss) {
    // not cached — load from the database
}

err = mainRedis.RemoveCache(ctx, "user:1", "user:2")
```

Add another instance with `GetRedisEnvConfig("session", "SESSION_REDIS_")`, the same way as Postgres.

### Message broker (STOMP)

Works with any STOMP broker — ActiveMQ, RabbitMQ (STOMP plugin), Artemis, Amazon MQ. The broker is not wired by default, so the server starts without one.

#### 1. Run a broker locally (optional)

RabbitMQ with the STOMP plugin enabled, from `docker-compose.yml`:

```bash
docker compose --profile broker up -d
```

Management UI: http://localhost:15672 (app / app).

#### 2. Configure

```env
STOMP_ADDRESS=localhost:61613
STOMP_LOGIN=app
STOMP_PASSCODE=app
STOMP_HOST=/                       # RabbitMQ virtual host — required for RabbitMQ
STOMP_HEARTBEAT=10                 # Seconds
STOMP_RECONNECT_INTERVAL=5         # Seconds; 0 disables auto-reconnect
```

#### 3. Connect in `main.go`

```go
import "go-serviceboilerplate/infrastructures/message_broker/stomp"

mainStomp := stomp.NewStompInstance(configs, configs.Envs.MainStomp)
```

`Close()` waits for in-flight message handlers before disconnecting. Add it to the shutdown sequence at the end of `main.go`, after `e.Shutdown`:

```go
if err := e.Shutdown(shutdownCtx); err != nil { ... }
if err := mainStomp.Close(); err != nil {
    configs.Logger.Error("STOMP close failed", "error", err)
}
```

#### 4. Publish from a repository

Depend on the `message_broker.MessageBroker` interface, not the STOMP type, so the protocol can change without touching this code.

```go
// infrastructures/repositories/orders/handler.go
package orders

import (
    "context"
    "go-serviceboilerplate/commons/models"
    "go-serviceboilerplate/infrastructures/message_broker"
)

type OrdersRepositories struct {
    broker message_broker.MessageBroker
}

func NewOrdersRepositories(broker message_broker.MessageBroker) *OrdersRepositories {
    return &OrdersRepositories{broker}
}

func (r *OrdersRepositories) PublishOrderCreated(ctx context.Context, order models.Order) error {
    // Structs are sent as JSON, string as text/plain, []byte as-is. Headers are optional
    return r.broker.Publish(ctx, "/queue/orders.created", order, map[string]string{
        "x-order-id": order.ID,
    })
}
```

#### 5. Consume in the interface layer

Consumers are an entry point like HTTP handlers, so they live under `interfaces/`, with the same `handler.go` + registration file split as `interfaces/http/api/<domain>/`.

```go
// interfaces/message_broker/orders/handler.go
package orders

import (
    "context"
    usecaseOrders "go-serviceboilerplate/applications/usecases/orders"
    "go-serviceboilerplate/commons/models"
)

type OrdersConsumer struct {
    ordersUsecase *usecaseOrders.OrdersUsecase
}

func NewOrdersConsumer(ordersUsecase *usecaseOrders.OrdersUsecase) *OrdersConsumer {
    return &OrdersConsumer{ordersUsecase}
}

// HandleOrderCreated returns nil to acknowledge the message, or an error to reject it so the broker redelivers it
func (h *OrdersConsumer) HandleOrderCreated(ctx context.Context, msg models.BrokerMessage) error {
    var order models.Order
    if err := msg.Bind(&order); err != nil {
        return nil // malformed payload will never succeed: ack it instead of redelivering forever
    }

    return h.ordersUsecase.ProcessOrder(ctx, order)
}
```

```go
// interfaces/message_broker/orders/subscription.go
package orders

import "go-serviceboilerplate/infrastructures/message_broker"

func (h *OrdersConsumer) RegisterSubscriptions(broker message_broker.MessageBroker) error {
    // The last argument is optional SUBSCRIBE headers, e.g. a prefetch limit
    return broker.Subscribe("/queue/orders.created", h.HandleOrderCreated, map[string]string{
        "prefetch-count": "10",
    })
}
```

```go
// main.go
ordersRepositories := repositoryOrders.NewOrdersRepositories(mainStomp)
ordersUsecase := usecaseOrders.NewOrdersUsecase(ordersRepositories)

ordersConsumer := orders.NewOrdersConsumer(ordersUsecase)
if err := ordersConsumer.RegisterSubscriptions(mainStomp); err != nil {
    configs.Logger.Fatal("Failed to register order subscriptions", "error", err)
}
```

#### Behaviour

- **Reconnect** — if the connection drops, it reconnects every `STOMP_RECONNECT_INTERVAL` seconds and resubscribes every active subscription. `Publish` reconnects and retries once.
- **Ack / nack** — each message is acknowledged individually after the handler returns `nil`. An error or a panic sends a NACK and the broker redelivers it (or dead-letters it, depending on broker setup).
- **At-least-once** — a message can be delivered more than once (e.g. after a reconnect), so make handlers idempotent.
- **One message at a time per subscription** — set a prefetch limit (`prefetch-count` for RabbitMQ, `activemq.prefetchSize` for ActiveMQ) so a slow handler doesn't stall the connection.
- **Destinations** — `/queue/<name>` for point-to-point, `/topic/<name>` for publish/subscribe. Brokers may support more (e.g. RabbitMQ `/exchange/<name>/<routing-key>`).
- **More connections** — add a config with `GetStompEnvConfig("events", "EVENTS_STOMP_")` and call `stomp.NewStompInstance` again, the same way as Postgres and Redis.

### S3-compatible storage

The same client works for AWS S3, Cloudflare R2 and MinIO — only the env vars change:

| Provider | `S3_ENDPOINT` | `S3_REGION` | `S3_USE_PATH_STYLE` |
|---|---|---|---|
| AWS S3 | *(empty)* | e.g. `ap-southeast-1` | `false` |
| Cloudflare R2 | `https://<account_id>.r2.cloudflarestorage.com` | `auto` | `false` |
| MinIO | `http://localhost:9000` | `us-east-1` | `true` |

```go
mainS3 := s3.NewS3Instance(configs, configs.Envs.MainS3)

mainS3.UploadObject(ctx, "avatars/1.png", file, "image/png")
mainS3.GetPublicObjectURL("avatars/1.png")
mainS3.GetPresignedURL(ctx, "invoices/1.pdf", 0)                       // temporary download link
mainS3.GetPresignedUploadURL(ctx, "avatars/2.png", "image/png", 0)     // let the client upload directly
```

Pass `0` as the expiry to use `S3_PRESIGN_EXPIRE`. Add another bucket with `GetS3EnvConfig("media", "MEDIA_S3_")`, the same way as Postgres and Redis.

### Local storage

Stores files in a directory on the server — useful for file caches, generated files, or local config. Every key is confined to `LOCAL_STORAGE_BASE_DIR`: keys like `../etc/passwd` and symlinks pointing outside it are rejected.

```go
localStorage := localstorage.NewLocalStorageInstance(configs, configs.Envs.MainLocalStorage)
defer localStorage.Close()

// Write — parent directories are created; the write is atomic (no half-written files)
err := localStorage.WriteFile("config/settings.json", data)
err = localStorage.SaveFile("exports/report.csv", reader)

// Read
data, err := localStorage.ReadFile("config/settings.json")
if errors.Is(err, fs.ErrNotExist) {
    // not found
}
file, err := localStorage.GetFile("exports/report.csv") // stream; close it when done
defer file.Close()

// Inspect and clean up
exists, err := localStorage.FileExists("config/settings.json")
keys, err := localStorage.ListFiles("cache")        // recursive; "" lists everything
err = localStorage.DeleteFile("exports/report.csv") // missing file is not an error
err = localStorage.DeleteDir("cache")               // remove a folder and its contents
```

**Docker** — files in the container are lost when it is recreated. Mount a volume at the base directory to keep them:

```yaml
# docker-compose.yml
services:
  api:
    environment:
      LOCAL_STORAGE_BASE_DIR: /app/storage
    volumes:
      - app-storage:/app/storage
volumes:
  app-storage:
```

If the container runs as a non-root user, make sure that user can write to the mounted directory. Add another directory with `GetLocalStorageEnvConfig("cache", "CACHE_STORAGE_")`.

### LLM

`langchain.NewLangChainInstance(configs, configs.Envs.MainLLM)` returns the model for the provider set in `LLM_PROVIDER`, or `nil` when it is empty. Every provider is a langchaingo `llms.Model`, so chains, agents and tools work the same way whichever one is configured:

```go
llm := langchain.NewLangChainInstance(configs, configs.Envs.MainLLM)

response, err := llm.LLM.GenerateContent(ctx, messages,
	append(llm.CallOptions(), llms.WithStreamingFunc(onToken))...) // CallOptions adds LLM_TEMPERATURE where supported
if errors.Is(err, models.ErrLLMRefusal) {
	// Claude declined the request (after any fallback)
}
```

**Claude (`LLM_PROVIDER=anthropic`)** uses the official Anthropic Go SDK behind the same `llms.Model` interface (langchaingo's built-in Anthropic client sends parameters current Claude models reject). Defaults to `claude-opus-5-5`. Differences from the other providers:

- **No temperature** — current Claude models reject sampling parameters; `LLM_TEMPERATURE` is ignored with a warning. Tune `LLM_EFFORT` (`low` → `max`, default `high`) instead.
- **Refusal fallback** — when Claude's safety classifiers decline a request, the API re-runs it on Anthropic's recommended fallback model (`LLM_REFUSAL_FALLBACK=true`, on models that support it). If everything declines, the call returns `models.ErrLLMRefusal`.
- **Forced tool choice** (`required` / a named tool) is sent as `auto`; Claude rejects forced tool use. `none` works.
- **Tool loops keep Claude's reasoning** — the adapter restores Claude's original assistant turn (including its thinking blocks) when an agent sends it back, which langchaingo's message types cannot carry. This is per process, so keep one tool loop on one instance.
- Streaming works through `llms.WithStreamingFunc` (and `WithStreamingReasoningFunc` for reasoning summaries).

Keep prompts as files in `files/agents/prompts/` and load them with `utils.GetAgentPromptFileContent`.

### Agents (multi-agent, tools, different models)

> Diagrams of the request flow, the `main.go` wiring and multi-agent setups: open [`documentations/agent-wiring.html`](documentations/agent-wiring.html) in a browser.

An `agents.Agent` (`infrastructures/langchain/agents`) is a model with a role and tools. `Run` sends the input, executes the tools the model calls (in parallel when it calls several), sends the results back, and repeats until the model answers. It uses each provider's native tool calling, so it works with every provider above.

**1. Configure one LLM per model/provider you need** — the main one uses the `LLM_` prefix; add more with any prefix:

```go
// commons/models/configs.go → ENVConfig:  FastLLM LLMConfig
// infrastructures/configurations/env.go:  FastLLM: GetLLMEnvConfig("fast", "FAST_LLM_"),   // FAST_LLM_PROVIDER, FAST_LLM_MODEL, ...

mainLLM := langchain.NewLangChainInstance(configs, configs.Envs.MainLLM)
fastLLM := langchain.NewLangChainInstance(configs, configs.Envs.FastLLM)
```

**2. Write tools — the same clean-architecture flow as HTTP handlers:**

| HTTP | Agent tool |
|---|---|
| Request model in `commons/models` (`json` + `validate` tags) | Tool input model in `commons/models` (`json` + `validate` + `description` tags) |
| `c.Bind` + `c.Validate` | `agents.NewTool` decodes and validates the model's arguments — and generates the JSON schema the model sees from the same tags |
| Handler in `interfaces/http/api/<domain>` calls a use case | Tool in `interfaces/agents/<domain>` calls a use case |
| `RegisterRoutes` | `RegisterTools`, gathered by `agents.NewAgentTools(usecases...)` |
| `utils.ErrorResponse` | Same rules: `utils.New…Error` messages reach the model; other errors are hidden behind an error ID and logged |

```go
// commons/models/orders.go
type GetOrderToolInput struct {
	OrderID string `json:"order_id" validate:"required" description:"The order ID, e.g. ord_123"`
}

// interfaces/agents/orders/handler.go
func (h *OrdersAgentTools) RegisterTools() []agents.Tool {
	return []agents.Tool{
		agents.NewTool("get_order", "Returns an order's status and items. Use it when the user asks about an order.", h.GetOrder),
	}
}

func (h *OrdersAgentTools) GetOrder(ctx context.Context, input models.GetOrderToolInput) (string, error) {
	order, err := h.ordersUsecase.GetOrder(ctx, input.OrderID) // ctx carries the request ID and user claims
	if err != nil {
		return "", err // e.g. utils.NewNotFoundError → the model reads "order ord_123 not found" and can react
	}
	return agents.JSON(order)
}
```

Register a new domain in `interfaces/agents/handler.go` (a field plus its use cases in `NewAgentTools`), then wire it once in `main.go` like the HTTP handlers: `agentTools := agents.NewAgentTools(systemUsecase, ordersUsecase)`. Use `struct{}` as the input type for tools without input; `agents.FromLangChainTool(tool)` wraps existing langchaingo `tools.Tool` implementations.

**3. Create agents — each can use a different LLM or model — and combine them.** `AsTool` lets one agent delegate to another:

```go
researcher := &agents.Agent{
	Name:         "researcher",
	LLM:          fastLLM,                 // another provider
	SystemPrompt: researcherPrompt,        // utils.GetAgentPromptFileContent("researcher.md")
	Tools:        agentTools.Search.RegisterTools(),   // only the tools this agent's job needs
}

writer := &agents.Agent{
	Name:  "writer",
	LLM:   mainLLM,
	Model: "claude-sonnet-5-5",            // same provider, different model for this agent only
	Tools: agentTools.Orders.RegisterTools(),
}

coordinator := &agents.Agent{
	Name:         "coordinator",
	LLM:          mainLLM,
	SystemPrompt: coordinatorPrompt,
	Tools: []agents.Tool{
		researcher.AsTool("Finds facts. Give it one precise question."),
		writer.AsTool("Writes the final answer from the facts you give it."),
	},
}

result, err := coordinator.Run(ctx, userMessage,
	agents.WithHistory(previousMessages),                                      // continue a conversation
	agents.WithOnToken(func(ctx context.Context, chunk string) error { ... }), // stream to SSE
	agents.WithOnToolCall(func(ctx context.Context, e agents.ToolCallEvent) { ... }),
)
// result.Output — final answer; result.Messages — save it to continue the conversation next time
```

- Agents hold no per-run state: create them once at startup and share them between requests.
- `MaxIterations` (default 10) stops a model that keeps calling tools; the run then returns `models.ErrAgentMaxIterations`.
- A sub-agent starts fresh for every task, so the delegating agent must put all needed context in the task text.

## Module Conventions

Every module (a folder under `applications/usecases/`, `infrastructures/repositories/`, `interfaces/http/api/` or `interfaces/http/middlewares/`) uses the same files:

| File | Holds |
|---|---|
| `handler.go` | The module struct, its `New...` constructor and every function called from outside the module (the entry points other layers or modules use) |
| `helper.go` | Everything that is only used inside the module, exported or not |
| `constant.go` | Constants and vars that only this module uses |
| `route.go` | Interface modules only: `RegisterRoutes` |

- No helper function and no constant in `handler.go`: a function called from outside the module stays in `handler.go`, one used only inside goes to `helper.go`. Do not split `handler.go` by resource. A constant shared by several modules goes to `commons/models/`; one used by a single module goes to that module's `constant.go`.
- Errors with a fixed message always live in `commons/models/` (`models.ErrXxx`).
- Naming: one feature name in every layer (`accounts`, `oauth`, `admin`, ...): `AccountsUsecase`, `AccountsHandler`, `commons/models/accounts.go`. Repositories are named after the data (`UsersRepositories`). Middlewares are `New<Name>Middleware`. Imports in `main.go` use a layer alias: `usecaseAccounts`, `repositoryUsers`, `accountsAPI`, `rateLimitMiddleware`.

`instruction.md` has the full rules, the naming table and the commands that check them.

## Adding a New Domain

1. Add models to `commons/models/`
2. Add repository to `infrastructures/repositories/<domain>/handler.go` (query via `dbInstances.MainDB`; helpers in `helper.go`)
3. If the model needs a table, register it for auto-migration in `infrastructures/databases/handler.go`
4. Add use case to `applications/usecases/<domain>/handler.go` (helpers in `helper.go`)
5. Add handler + routes under `interfaces/http/api/<domain>/`
6. Register routes in `main.go`

See `instruction.md` for the full conventions.

## Author

**Prasetya Ikra Priyadi** — [mail@prasetyapriyadi.my.id](mailto:mail@prasetyapriyadi.my.id)
