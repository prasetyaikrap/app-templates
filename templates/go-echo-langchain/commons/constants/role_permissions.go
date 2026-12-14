package constants

import (
	"fmt"
	"go-serviceboilerplate/commons/models"
	"slices"
)

const (
	ROLE_SUPERADMIN = "superadmin"
	ROLE_ADMIN      = "admin"
	ROLE_EDITOR     = "editor"
	ROLE_MEMBER     = "member"
)

const SCOPE_GLOBAL = "global"

var SCOPE_TYPES = []string{}

const (
	PERMISSION_ADMIN_DASHBOARD_ACCESS = "admin_dashboard_access"

	PERMISSION_USER_MANAGEMENT_ACCESS          = "user_management_access"
	PERMISSION_USER_MANAGEMENT_MODIFY          = "user_management_modify"
	PERMISSION_USER_MANAGEMENT_ASSIGN_ROLE     = "user_management_assign_role"
	PERMISSION_USER_MANAGEMENT_REVOKE_SESSIONS = "user_management_revoke_sessions"

	PERMISSION_RBAC_ACCESS = "rbac_access"
	PERMISSION_RBAC_CREATE = "rbac_create"
	PERMISSION_RBAC_MODIFY = "rbac_modify"
	PERMISSION_RBAC_DELETE = "rbac_delete"
)

var PERMISSION_CATALOG = []models.PermissionDefinition{
	{Key: PERMISSION_ADMIN_DASHBOARD_ACCESS, Resource: "admin_dashboard", ScopeType: SCOPE_GLOBAL, Category: "Admin dashboard", Name: "Access the admin dashboard", Description: "Log in through the admin client"},

	{Key: PERMISSION_USER_MANAGEMENT_ACCESS, Resource: "user_management", ScopeType: SCOPE_GLOBAL, Category: "User management", Name: "View users", Description: "List and view users"},
	{Key: PERMISSION_USER_MANAGEMENT_MODIFY, Resource: "user_management", ScopeType: SCOPE_GLOBAL, Category: "User management", Name: "Modify users", Description: "Suspend or unsuspend users, mark an email verified, send or get a password reset link"},
	{Key: PERMISSION_USER_MANAGEMENT_ASSIGN_ROLE, Resource: "user_management", ScopeType: SCOPE_GLOBAL, Category: "User management", Name: "Assign roles", Description: "Change the roles of a user"},
	{Key: PERMISSION_USER_MANAGEMENT_REVOKE_SESSIONS, Resource: "user_management", ScopeType: SCOPE_GLOBAL, Category: "User management", Name: "Revoke sessions", Description: "Force a user to log out everywhere"},

	{Key: PERMISSION_RBAC_ACCESS, Resource: "rbac", ScopeType: SCOPE_GLOBAL, Category: "Roles and permissions", Name: "View roles", Description: "View roles and the permission catalog"},
	{Key: PERMISSION_RBAC_CREATE, Resource: "rbac", ScopeType: SCOPE_GLOBAL, Category: "Roles and permissions", Name: "Create roles", Description: "Create custom roles"},
	{Key: PERMISSION_RBAC_MODIFY, Resource: "rbac", ScopeType: SCOPE_GLOBAL, Category: "Roles and permissions", Name: "Modify roles", Description: "Edit custom roles"},
	{Key: PERMISSION_RBAC_DELETE, Resource: "rbac", ScopeType: SCOPE_GLOBAL, Category: "Roles and permissions", Name: "Delete roles", Description: "Delete custom roles that no user holds"},
}

var SYSTEM_ROLES = buildSystemRoles(PERMISSION_CATALOG)

// buildSystemRoles returns the system roles for a catalog. superadmin and admin hold every permission of the
// catalog, so a permission a project adds later reaches them without touching this list.
func buildSystemRoles(catalog []models.PermissionDefinition) []models.SystemRoleDefinition {
	allPermissions := make([]string, 0, len(catalog))
	for _, permission := range catalog {
		allPermissions = append(allPermissions, permission.Key)
	}

	return []models.SystemRoleDefinition{
		{
			Key:         ROLE_SUPERADMIN,
			ScopeType:   SCOPE_GLOBAL,
			Name:        "Super admin",
			Description: "Every permission. Held only by the account managed through the environment",
			Permissions: allPermissions,
		},
		{
			Key:         ROLE_ADMIN,
			ScopeType:   SCOPE_GLOBAL,
			Name:        "Admin",
			Description: "Every permission. The administrator appointed inside the app",
			Permissions: append([]string(nil), allPermissions...),
		},
		{
			Key:         ROLE_EDITOR,
			ScopeType:   SCOPE_GLOBAL,
			Name:        "Editor",
			Description: "Can open the admin dashboard but cannot manage users or roles",
			Permissions: []string{PERMISSION_ADMIN_DASHBOARD_ACCESS},
		},
		{
			Key:         ROLE_MEMBER,
			ScopeType:   SCOPE_GLOBAL,
			Name:        "Member",
			Description: "Default role of new accounts",
			Permissions: []string{},
		},
	}
}

// ValidateSystemRoles checks PERMISSION_CATALOG and SYSTEM_ROLES. Call it on startup: a definition mistake must
// stop the service instead of seeding a broken role.
func ValidateSystemRoles() error {
	return ValidateRoleDefinitions(PERMISSION_CATALOG, SYSTEM_ROLES)
}

// IsKnownScopeType reports whether the scope type is SCOPE_GLOBAL or one registered in SCOPE_TYPES.
func IsKnownScopeType(scopeType string) bool {
	return scopeType == SCOPE_GLOBAL || slices.Contains(SCOPE_TYPES, scopeType)
}

// ValidateRoleDefinitions fails when the catalog repeats a key, a role repeats a key or name, a scope type is not
// registered, a role grants a permission that is not in the catalog, or a role grants a permission narrower than
// allowed: a global permission needs a global role, a permission of scope type T fits global roles and roles of T.
func ValidateRoleDefinitions(catalog []models.PermissionDefinition, roles []models.SystemRoleDefinition) error {
	catalogKeys := make(map[string]string, len(catalog))
	for _, permission := range catalog {
		if _, exists := catalogKeys[permission.Key]; exists {
			return fmt.Errorf("permission %s is defined twice in the catalog", permission.Key)
		}
		if !IsKnownScopeType(permission.ScopeType) {
			return fmt.Errorf("%w %q on permission %s", models.ErrUnknownScopeType, permission.ScopeType, permission.Key)
		}
		catalogKeys[permission.Key] = permission.ScopeType
	}

	roleKeys := make(map[string]struct{}, len(roles))
	roleNames := make(map[string]struct{}, len(roles))
	for _, role := range roles {
		if !IsKnownScopeType(role.ScopeType) {
			return fmt.Errorf("%w %q on role %s", models.ErrUnknownScopeType, role.ScopeType, role.Key)
		}

		roleKey := role.ScopeType + "/" + role.Key
		if _, exists := roleKeys[roleKey]; exists {
			return fmt.Errorf("system role %s is defined twice", role.Key)
		}
		roleKeys[roleKey] = struct{}{}

		roleName := role.ScopeType + "/" + role.Name
		if _, exists := roleNames[roleName]; exists {
			return fmt.Errorf("system role name %q is used twice", role.Name)
		}
		roleNames[roleName] = struct{}{}

		for _, key := range role.Permissions {
			permissionScope, ok := catalogKeys[key]
			if !ok {
				return fmt.Errorf("role %s grants %s, which is not in the permission catalog", role.Key, key)
			}
			if permissionScope == SCOPE_GLOBAL && role.ScopeType != SCOPE_GLOBAL ||
				permissionScope != SCOPE_GLOBAL && role.ScopeType != SCOPE_GLOBAL && role.ScopeType != permissionScope {
				return fmt.Errorf("%w: role %s (%s) grants %s (%s)", models.ErrPermissionScopeMismatch, role.Key, role.ScopeType, key, permissionScope)
			}
		}
	}

	return nil
}
