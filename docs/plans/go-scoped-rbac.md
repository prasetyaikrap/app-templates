# Scoped RBAC in the Go auth templates

## Goal

`go-echo-auth` and `go-echo-langchain` only have app-wide roles: a user holds a role everywhere and `/auth/me` returns
a flat `permissions` list. Add **scoped permissions**, following BRIQ's model
(`/home/prasetya-moonlay/Projects/Synapse/briq-project/backend`) in a generic form, so a project can grant roles inside
one resource (a workspace, a project, ...) without changing the RBAC core.

This plan runs **before** `tanstack-templates.md`: the frontend codes against the `access` contract defined here.

Paths are relative to `templates/go-echo-auth/` unless stated. `go-echo-langchain` has byte-identical RBAC files and is
updated in the last step.

## Decisions (agreed)

1. **Access contract** shared with the frontend (`UserAccess` in the TanStack templates), key names fixed:

   ```json
   "access": {
     "global": ["user_management_access", "rbac_access"],
     "scopes": { "<scope_type>": { "<scope_id>": ["<permission>"] } }
   }
   ```

   Effective permissions inside scope `T`/`id` = `global` ∪ `scopes[T][id]`.
2. **The templates register no scope type.** `scopes` is always `{}` out of the box, but the whole path (catalog,
   roles, assignment, middleware, `/auth/me`) works for any scope type a project registers. Tests register a test scope.
3. **Generic, not BRIQ's domain**: no workspace/project tables. A scope id is an opaque string the project owns.
4. **`/auth/me` replaces `permissions` with `access`** (breaking change, acceptable for a template).
5. **Client IP**: the TanStack admin template calls the auth endpoints from its server, so the Go templates must trust
   `X-Forwarded-For` only from configured proxies (today `c.RealIP()` trusts the header from anyone, which also lets
   any client dodge the per-IP rate limit).

## Model

- `SCOPE_GLOBAL = "global"` plus `SCOPE_TYPES` (registered scope types, empty in the template) in
  `commons/constants/role_permissions.go`.
- **Permission** gets `ScopeType` (`global` or a registered type): the narrowest scope a role holding it may have.
  `global` → global roles only; `T` → global roles and roles of scope `T` (same idea as BRIQ's `permissions.scope_type`).
- **Role** gets `ScopeType` (where it can be given). Name and key become unique per `(scope_type, name)` /
  `(scope_type, key)`. System roles (`superadmin`, `admin`, `editor`, `member`) stay `global`.
- **UserRole** gets `ScopeID` (`varchar(100)`, not null, `''` for a global role). Primary key becomes
  `(user_id, role_id, scope_id)`. Rule, enforced in the usecase: global role ⇔ empty `ScopeID`.
- **UserAccess** (`commons/models/role_permissions.go`) becomes `Global PermissionSet`,
  `Scopes map[string]map[string]PermissionSet`, `Suspended bool`, with `In(scopeType, scopeID) PermissionSet`
  returning global ∪ that scope.
- Fresh project: no existing database to carry over. Change the table structs directly; `AutoMigrate` builds the new
  schema from scratch. No migration script, no compatibility code for the old shape.

## Conventions for every step

- Follow `templates/go-echo-auth/instruction.md` (layering, `utils.SuccessResponse`/`ErrorResponse`, comments only as
  doc comments above functions).
- Each step ends with `go vet` and `go test` on the touched packages (Postgres tests use `testdb`).

## Steps

- [x] **1. Model, catalog and seed**
  - `commons/models/databases.go`: `ScopeType` on `Permission` and `Role`, `ScopeID` on `UserRole`, new indexes/PK.
  - `commons/models/role_permissions.go`: `ScopeType` on `PermissionDefinition`/`SystemRoleDefinition`, new
    `UserAccess` shape with `In(...)`, errors `ErrUnknownScopeType`, `ErrPermissionScopeMismatch`.
  - `commons/constants/role_permissions.go`: `SCOPE_GLOBAL`, `SCOPE_TYPES`, every catalog entry and system role
    `global`; `ValidateRoleDefinitions` also rejects unknown scope types and a role holding a permission narrower
    than allowed.
  - `infrastructures/databases/postgres/seed_role_permissions.go`: sync `scope_type`.
  - Tests: constants and seed tests updated; new cases for scope validation.

- [x] **2. Repository**
  - `infrastructures/repositories/role_permissions/handler.go`:
    - `GetUserAccess` loads global and scoped permissions in one query (join `roles` for `scope_type`, `user_roles.scope_id`).
    - `GetUserRoles(ctx, userID)` returns roles with their `ScopeID`.
    - `ReplaceUserRoles(ctx, userID, scopeType, scopeID, roleIDs, createdBy)` replaces the roles of one scope only.
    - `ListRoles(ctx, scopeType)` filters by scope type (empty = all).
  - Tests: access with global + two scopes, replace in one scope leaves others untouched.

- [x] **3. Middleware and request context**
  - `commons/utils`: the request ctx stores the whole `*models.UserAccess` instead of a `PermissionSet`.
  - `interfaces/http/middlewares/authentications`: `RequirePermission`/`RequireAnyPermission` keep checking `global`.
    New `RequireScopedPermission(scopeType, param string, permissions...)` and `RequireAnyScopedPermission(...)` read
    the scope id from the route param `param` and check `access.In(scopeType, id)`.
  - Tests: scoped allow/deny, global permission passes a scoped check, unknown scope id denies.

- [x] **4. Usecases, handlers and contract**
  - `/auth/me` (`accounts`): `MeResponse.Permissions` → `Access` (`{global, scopes}`); `RoleSummary` gets
    `scope_type` and `scope_id`.
  - `admin` roles: `scope_type` on create (default `global`, must be registered), returned on every role, optional
    `?scope_type=` filter on list; permissions given to a role must fit its scope (decision 1 of the model).
  - `admin` user roles: `PUT /admin/users/:id/roles` takes `{scope_type, scope_id, role_ids}`
    (`scope_type` default `global`, `scope_id` required unless global, every role must have that `scope_type`).
    Global keeps `min=1` role; a scoped call may send `[]` to remove the user from the scope. The actor must hold
    every permission of a changed role in `global` ∪ that scope. Last-admin and superadmin rules stay global only.
  - `AdminUserResponse` roles carry `scope_type`/`scope_id`.
  - Swagger annotations updated; tests for every new path.

- [x] **5. Trusted proxies**
  - New env `TRUSTED_PROXIES` (comma-separated CIDRs/IPs, empty by default) in configs and `.env_example`.
  - `main.go`: set `e.IPExtractor` to `echo.ExtractIPFromXFFHeader` trusting those ranges, else
    `echo.ExtractIPDirect()`. Update the rate limit doc comment.
  - Test: a spoofed `X-Forwarded-For` from an untrusted address is ignored.

- [x] **6. Docs**
  - `instruction.md` and `README.md`: scoped RBAC section (how to register a scope type, catalog `ScopeType`, the
    scoped middlewares, the `access` contract), `TRUSTED_PROXIES`.
  - Regenerate swagger: `go run github.com/swaggo/swag/cmd/swag@v1.16.4 init`.

- [x] **7. Port to `go-echo-langchain`**
  - Apply steps 1–6 (copy the files that were identical, re-apply by hand where they differ; check the agent
    usecases for permission checks that read the old ctx `PermissionSet`).
  - `go vet`, `go test`, swagger regen.

## Out of scope

- Domain tables for a scope (workspaces, projects) and endpoints for scope owners to manage their own members.
- Putting permissions in the access token (they stay loaded from the database per request).
- Migration scripts or compatibility with databases created by earlier template versions.
