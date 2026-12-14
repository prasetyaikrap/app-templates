package postgres_test

import (
	"context"
	"go-serviceboilerplate/commons/constants"
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/infrastructures/databases/postgres"
	"go-serviceboilerplate/infrastructures/databases/postgres/testdb"
	"slices"
	"testing"

	"gorm.io/gorm"
)

func sync(t *testing.T, db *gorm.DB, catalog []models.PermissionDefinition, roles []models.SystemRoleDefinition) {
	t.Helper()

	if err := postgres.SyncRolePermissions(context.Background(), db, catalog, roles); err != nil {
		t.Fatalf("sync: %v", err)
	}
}

func rolePermissionKeys(t *testing.T, db *gorm.DB, roleKey string) []string {
	t.Helper()

	var keys []string
	err := db.Raw(`SELECT rp.permission_key FROM role_permissions rp JOIN roles r ON r.id = rp.role_id WHERE r.key = ? ORDER BY 1`, roleKey).Scan(&keys).Error
	if err != nil {
		t.Fatal(err)
	}

	return keys
}

func count(t *testing.T, db *gorm.DB, table string) int64 {
	t.Helper()

	var n int64
	if err := db.Table(table).Count(&n).Error; err != nil {
		t.Fatal(err)
	}

	return n
}

func TestSyncIsIdempotent(t *testing.T) {
	db := testdb.Open(t)

	sync(t, db, constants.PERMISSION_CATALOG, constants.SYSTEM_ROLES)
	var firstIDs []string
	db.Table("roles").Order("key").Pluck("id", &firstIDs)

	sync(t, db, constants.PERMISSION_CATALOG, constants.SYSTEM_ROLES)
	var secondIDs []string
	db.Table("roles").Order("key").Pluck("id", &secondIDs)

	if got := count(t, db, "permissions"); got != int64(len(constants.PERMISSION_CATALOG)) {
		t.Errorf("permissions = %d", got)
	}
	if got := count(t, db, "roles"); got != 4 {
		t.Errorf("roles = %d, want 4", got)
	}
	if !slices.Equal(firstIDs, secondIDs) {
		t.Error("a second sync must keep the same role rows")
	}
	if got := rolePermissionKeys(t, db, "admin"); len(got) != len(constants.PERMISSION_CATALOG) {
		t.Errorf("admin holds %d permissions", len(got))
	}
	if got := rolePermissionKeys(t, db, "member"); len(got) != 0 {
		t.Errorf("member holds %v", got)
	}
}

func TestSyncRemovesPermissionFromEveryRole(t *testing.T) {
	db := testdb.Open(t)
	sync(t, db, constants.PERMISSION_CATALOG, constants.SYSTEM_ROLES)

	custom := models.Role{Name: "Support", Description: "custom"}
	if err := db.Create(&custom).Error; err != nil {
		t.Fatal(err)
	}
	db.Create(&models.RolePermission{RoleID: custom.ID, PermissionKey: constants.PERMISSION_RBAC_DELETE})
	db.Create(&models.RolePermission{RoleID: custom.ID, PermissionKey: constants.PERMISSION_RBAC_ACCESS})

	var reduced []models.PermissionDefinition
	for _, permission := range constants.PERMISSION_CATALOG {
		if permission.Key != constants.PERMISSION_RBAC_DELETE {
			reduced = append(reduced, permission)
		}
	}
	roles := []models.SystemRoleDefinition{{Key: "admin", Name: "Admin", ScopeType: constants.SCOPE_GLOBAL, Permissions: []string{constants.PERMISSION_RBAC_ACCESS}}}
	sync(t, db, reduced, roles)

	if got := count(t, db, "permissions"); got != int64(len(reduced)) {
		t.Errorf("permissions = %d, want %d", got, len(reduced))
	}
	var holders int64
	db.Table("role_permissions").Where("permission_key = ?", constants.PERMISSION_RBAC_DELETE).Count(&holders)
	if holders != 0 {
		t.Errorf("%d roles still hold the removed permission", holders)
	}

	var customKeys []string
	db.Table("role_permissions").Where("role_id = ?", custom.ID).Pluck("permission_key", &customKeys)
	if !slices.Equal(customKeys, []string{constants.PERMISSION_RBAC_ACCESS}) {
		t.Errorf("custom role keeps its other permissions, got %v", customKeys)
	}
}

func TestSyncResetsSystemRolesAndLeavesCustomRolesAlone(t *testing.T) {
	db := testdb.Open(t)
	sync(t, db, constants.PERMISSION_CATALOG, constants.SYSTEM_ROLES)

	var editorID string
	db.Table("roles").Where("key = ?", "editor").Pluck("id", &editorID)
	db.Create(&models.RolePermission{RoleID: editorID, PermissionKey: constants.PERMISSION_RBAC_DELETE})
	db.Where("role_id = ? AND permission_key = ?", editorID, constants.PERMISSION_ADMIN_DASHBOARD_ACCESS).Delete(&models.RolePermission{})
	db.Table("roles").Where("id = ?", editorID).Updates(map[string]any{"name": "Hacked"})

	custom := models.Role{Name: "Support"}
	db.Create(&custom)
	db.Create(&models.RolePermission{RoleID: custom.ID, PermissionKey: constants.PERMISSION_USER_MANAGEMENT_ACCESS})

	sync(t, db, constants.PERMISSION_CATALOG, constants.SYSTEM_ROLES)

	if got := rolePermissionKeys(t, db, "editor"); !slices.Equal(got, []string{constants.PERMISSION_ADMIN_DASHBOARD_ACCESS}) {
		t.Errorf("editor permissions = %v, want reset to code", got)
	}
	var name string
	db.Table("roles").Where("id = ?", editorID).Pluck("name", &name)
	if name != "Editor" {
		t.Errorf("editor name = %q, want reset to code", name)
	}

	var customKeys []string
	db.Table("role_permissions").Where("role_id = ?", custom.ID).Pluck("permission_key", &customKeys)
	if !slices.Equal(customKeys, []string{constants.PERMISSION_USER_MANAGEMENT_ACCESS}) {
		t.Errorf("custom role changed: %v", customKeys)
	}
	var customRole models.Role
	db.First(&customRole, "id = ?", custom.ID)
	if customRole.Key != nil || customRole.IsSystem {
		t.Errorf("custom role was modified: %+v", customRole)
	}
}

func TestSyncRejectsInvalidDefinitions(t *testing.T) {
	db := testdb.Open(t)

	roles := []models.SystemRoleDefinition{{Key: "bad", Name: "Bad", ScopeType: constants.SCOPE_GLOBAL, Permissions: []string{"unknown_permission"}}}
	if err := postgres.SyncRolePermissions(context.Background(), db, constants.PERMISSION_CATALOG, roles); err == nil {
		t.Fatal("a role granting a permission outside the catalog must fail")
	}
	if got := count(t, db, "roles"); got != 0 {
		t.Errorf("nothing may be written when validation fails, got %d roles", got)
	}
}

func TestSyncSecondSystemUserIsRejected(t *testing.T) {
	db := testdb.Open(t)

	first := models.User{Email: "a@example.com", PasswordHash: "x", FullName: "A", IsSystem: true}
	second := models.User{Email: "b@example.com", PasswordHash: "x", FullName: "B", IsSystem: true}
	regular := models.User{Email: "c@example.com", PasswordHash: "x", FullName: "C"}
	other := models.User{Email: "d@example.com", PasswordHash: "x", FullName: "D"}

	if err := db.Create(&first).Error; err != nil {
		t.Fatal(err)
	}
	if err := db.Create(&second).Error; err == nil {
		t.Error("a second is_system user must be rejected")
	}
	if err := db.Create(&regular).Error; err != nil {
		t.Errorf("regular users are not limited: %v", err)
	}
	if err := db.Create(&other).Error; err != nil {
		t.Errorf("several regular users are allowed: %v", err)
	}
}

func TestSyncStoresScopeTypeAndAllowsSameKeyInTwoScopes(t *testing.T) {
	t.Cleanup(func() { constants.SCOPE_TYPES = []string{} })
	constants.SCOPE_TYPES = []string{"workspace"}
	db := testdb.Open(t)

	catalog := []models.PermissionDefinition{
		{Key: "g", ScopeType: "global", Resource: "r", Category: "c", Name: "G"},
		{Key: "w", ScopeType: "workspace", Resource: "r", Category: "c", Name: "W"},
	}
	roles := []models.SystemRoleDefinition{
		{Key: "owner", Name: "Owner", ScopeType: "global", Permissions: []string{"g", "w"}},
		{Key: "owner", Name: "Owner", ScopeType: "workspace", Permissions: []string{"w"}},
	}
	sync(t, db, catalog, roles)
	sync(t, db, catalog, roles)

	if got := count(t, db, "roles"); got != 2 {
		t.Errorf("roles = %d, want 2", got)
	}
	var scope string
	db.Table("permissions").Where("key = ?", "w").Pluck("scope_type", &scope)
	if scope != "workspace" {
		t.Errorf("permission scope_type = %q", scope)
	}
	var workspaceKeys []string
	db.Raw(`SELECT rp.permission_key FROM role_permissions rp JOIN roles r ON r.id = rp.role_id WHERE r.scope_type = 'workspace'`).Scan(&workspaceKeys)
	if !slices.Equal(workspaceKeys, []string{"w"}) {
		t.Errorf("workspace role permissions = %v", workspaceKeys)
	}
}

func TestSyncRejectsScopedRoleWithGlobalPermission(t *testing.T) {
	t.Cleanup(func() { constants.SCOPE_TYPES = []string{} })
	constants.SCOPE_TYPES = []string{"workspace"}
	db := testdb.Open(t)

	catalog := []models.PermissionDefinition{{Key: "g", ScopeType: "global"}}
	roles := []models.SystemRoleDefinition{{Key: "r", Name: "R", ScopeType: "workspace", Permissions: []string{"g"}}}
	if err := postgres.SyncRolePermissions(context.Background(), db, catalog, roles); err == nil {
		t.Fatal("a scoped role holding a global permission must fail")
	}
}
