package role_permissions_test

import (
	"context"
	"errors"
	"go-serviceboilerplate/commons/constants"
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/infrastructures/databases"
	"go-serviceboilerplate/infrastructures/databases/postgres/testdb"
	repositoryRolePermissions "go-serviceboilerplate/infrastructures/repositories/role_permissions"
	"slices"
	"testing"
	"time"
)

func TestSyncCatalogAndSystemRoles(t *testing.T) {
	db := testdb.Open(t)
	repo := repositoryRolePermissions.NewRolePermissionsRepositories(&databases.DatabaseInstance{MainDB: db})
	ctx := context.Background()

	if err := repo.SyncCatalog(ctx, constants.PERMISSION_CATALOG); err != nil {
		t.Fatal(err)
	}
	if err := repo.SyncSystemRoles(ctx, constants.SYSTEM_ROLES); err != nil {
		t.Fatal(err)
	}
	if err := repo.SyncSystemRoles(ctx, constants.SYSTEM_ROLES); err != nil {
		t.Fatalf("a second sync must not fail: %v", err)
	}

	var roles int64
	db.Model(&models.Role{}).Count(&roles)
	if roles != 4 {
		t.Errorf("roles = %d, want 4", roles)
	}
}

func TestGetUserAccessReturnsTheUnionOfRoles(t *testing.T) {
	db := testdb.Open(t)
	testdb.Seed(t, db)
	repo := repositoryRolePermissions.NewRolePermissionsRepositories(&databases.DatabaseInstance{MainDB: db})

	user := models.User{Email: "two@example.com", PasswordHash: "x", FullName: "Two"}
	db.Create(&user)

	custom := models.Role{Name: "Support"}
	db.Create(&custom)
	db.Create(&models.RolePermission{RoleID: custom.ID, PermissionKey: constants.PERMISSION_USER_MANAGEMENT_ACCESS})
	db.Create(&models.RolePermission{RoleID: custom.ID, PermissionKey: constants.PERMISSION_ADMIN_DASHBOARD_ACCESS})

	var editorID string
	db.Model(&models.Role{}).Where("key = ?", "editor").Pluck("id", &editorID)
	db.Create(&models.UserRole{UserID: user.ID, RoleID: editorID})
	db.Create(&models.UserRole{UserID: user.ID, RoleID: custom.ID})

	access, err := repo.GetUserAccess(context.Background(), user.ID)
	if err != nil {
		t.Fatal(err)
	}

	want := []string{constants.PERMISSION_ADMIN_DASHBOARD_ACCESS, constants.PERMISSION_USER_MANAGEMENT_ACCESS}
	if got := access.Permissions.Keys(); !slices.Equal(got, want) {
		t.Errorf("permissions = %v, want %v", got, want)
	}
	if access.Suspended {
		t.Error("user is not suspended")
	}
}

func TestGetUserAccessWithoutRolesAndSuspended(t *testing.T) {
	db := testdb.Open(t)
	testdb.Seed(t, db)
	repo := repositoryRolePermissions.NewRolePermissionsRepositories(&databases.DatabaseInstance{MainDB: db})

	now := time.Now()
	user := models.User{Email: "none@example.com", PasswordHash: "x", FullName: "None", SuspendedAt: &now}
	db.Create(&user)

	access, err := repo.GetUserAccess(context.Background(), user.ID)
	if err != nil {
		t.Fatal(err)
	}
	if len(access.Permissions) != 0 || !access.Suspended {
		t.Errorf("want no permissions and suspended, got %+v", access)
	}
}

func TestGetUserAccessUnknownUser(t *testing.T) {
	db := testdb.Open(t)
	repo := repositoryRolePermissions.NewRolePermissionsRepositories(&databases.DatabaseInstance{MainDB: db})

	_, err := repo.GetUserAccess(context.Background(), "01a27074-0a3e-7225-af5a-5730c1b88ff0")
	if !errors.Is(err, models.ErrUserNotFound) {
		t.Errorf("got %v, want ErrUserNotFound", err)
	}
}
