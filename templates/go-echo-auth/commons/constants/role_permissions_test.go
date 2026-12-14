package constants_test

import (
	"go-serviceboilerplate/commons/constants"
	"go-serviceboilerplate/commons/models"
	"slices"
	"strings"
	"testing"
)

func catalogKeys() []string {
	keys := make([]string, 0, len(constants.PERMISSION_CATALOG))
	for _, permission := range constants.PERMISSION_CATALOG {
		keys = append(keys, permission.Key)
	}

	return keys
}

func roleByKey(t *testing.T, key string) models.SystemRoleDefinition {
	t.Helper()

	for _, role := range constants.SYSTEM_ROLES {
		if role.Key == key {
			return role
		}
	}
	t.Fatalf("system role %s not found", key)

	return models.SystemRoleDefinition{}
}

func TestCatalogMatchesSpecification(t *testing.T) {
	want := []string{
		"admin_dashboard_access",
		"user_management_access", "user_management_modify", "user_management_assign_role", "user_management_revoke_sessions",
		"rbac_access", "rbac_create", "rbac_modify", "rbac_delete",
	}

	if got := catalogKeys(); !slices.Equal(got, want) {
		t.Errorf("catalog keys = %v, want %v", got, want)
	}
}

func TestSystemRolesMatchSpecification(t *testing.T) {
	if len(constants.SYSTEM_ROLES) != 4 {
		t.Fatalf("want 4 system roles, got %d", len(constants.SYSTEM_ROLES))
	}

	all := catalogKeys()
	for _, key := range []string{"superadmin", "admin"} {
		if got := roleByKey(t, key).Permissions; !slices.Equal(got, all) {
			t.Errorf("%s permissions = %v, want every catalog permission", key, got)
		}
	}
	if got := roleByKey(t, "editor").Permissions; !slices.Equal(got, []string{"admin_dashboard_access"}) {
		t.Errorf("editor permissions = %v", got)
	}
	if got := roleByKey(t, "member").Permissions; len(got) != 0 {
		t.Errorf("member permissions = %v, want none", got)
	}
}

func TestSuperadminAndAdminDoNotShareASlice(t *testing.T) {
	superadmin := roleByKey(t, "superadmin")
	admin := roleByKey(t, "admin")

	if len(superadmin.Permissions) > 0 && &superadmin.Permissions[0] == &admin.Permissions[0] {
		t.Error("superadmin and admin must not share one backing array")
	}
}

func TestValidateSystemRoles(t *testing.T) {
	if err := constants.ValidateSystemRoles(); err != nil {
		t.Fatalf("the template definitions must be valid: %v", err)
	}
}

func TestValidateRoleDefinitionsFailures(t *testing.T) {
	t.Cleanup(func() { constants.SCOPE_TYPES = []string{} })
	constants.SCOPE_TYPES = []string{"workspace"}

	catalog := []models.PermissionDefinition{{Key: "a", ScopeType: "global"}, {Key: "b", ScopeType: "global"}}
	scoped := []models.PermissionDefinition{{Key: "g", ScopeType: "global"}, {Key: "w", ScopeType: "workspace"}}

	tests := []struct {
		name    string
		catalog []models.PermissionDefinition
		roles   []models.SystemRoleDefinition
		wantErr string
	}{
		{"valid", catalog, []models.SystemRoleDefinition{{Key: "r", Name: "R", ScopeType: "global", Permissions: []string{"a", "b"}}}, ""},
		{"unknown permission", catalog, []models.SystemRoleDefinition{{Key: "r", Name: "R", ScopeType: "global", Permissions: []string{"a", "zzz"}}}, "zzz, which is not in the permission catalog"},
		{"duplicate catalog key", []models.PermissionDefinition{{Key: "a", ScopeType: "global"}, {Key: "a", ScopeType: "global"}}, nil, "defined twice in the catalog"},
		{"duplicate role key", catalog, []models.SystemRoleDefinition{{Key: "r", Name: "R1", ScopeType: "global"}, {Key: "r", Name: "R2", ScopeType: "global"}}, "system role r is defined twice"},
		{"unknown permission scope type", []models.PermissionDefinition{{Key: "a", ScopeType: "nope"}}, nil, "unknown scope type"},
		{"unknown role scope type", catalog, []models.SystemRoleDefinition{{Key: "r", Name: "R", ScopeType: "nope"}}, "unknown scope type"},
		{"global role holds scoped permission", scoped, []models.SystemRoleDefinition{{Key: "r", Name: "R", ScopeType: "global", Permissions: []string{"g", "w"}}}, ""},
		{"scoped role holds permission of its scope", scoped, []models.SystemRoleDefinition{{Key: "r", Name: "R", ScopeType: "workspace", Permissions: []string{"w"}}}, ""},
		{"scoped role holds global permission", scoped, []models.SystemRoleDefinition{{Key: "r", Name: "R", ScopeType: "workspace", Permissions: []string{"g"}}}, "narrower than allowed"},
		{"same key in two scopes", scoped, []models.SystemRoleDefinition{{Key: "r", Name: "R", ScopeType: "global"}, {Key: "r", Name: "R", ScopeType: "workspace"}}, ""},
		{"duplicate role name", catalog, []models.SystemRoleDefinition{{Key: "r1", Name: "R", ScopeType: "global"}, {Key: "r2", Name: "R", ScopeType: "global"}}, "is used twice"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := constants.ValidateRoleDefinitions(tt.catalog, tt.roles)

			if tt.wantErr == "" {
				if err != nil {
					t.Fatalf("unexpected error: %v", err)
				}
				return
			}
			if err == nil || !strings.Contains(err.Error(), tt.wantErr) {
				t.Fatalf("error %v does not contain %q", err, tt.wantErr)
			}
		})
	}
}

func TestEveryTemplateDefinitionIsGlobal(t *testing.T) {
	for _, permission := range constants.PERMISSION_CATALOG {
		if permission.ScopeType != constants.SCOPE_GLOBAL {
			t.Errorf("permission %s scope = %q", permission.Key, permission.ScopeType)
		}
	}
	for _, role := range constants.SYSTEM_ROLES {
		if role.ScopeType != constants.SCOPE_GLOBAL {
			t.Errorf("role %s scope = %q", role.Key, role.ScopeType)
		}
	}
	if len(constants.SCOPE_TYPES) != 0 {
		t.Errorf("the template registers no scope type, got %v", constants.SCOPE_TYPES)
	}
}
