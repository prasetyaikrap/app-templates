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

	"gorm.io/gorm"
)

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
	if got := access.Global.Keys(); !slices.Equal(got, want) {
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
	if len(access.Global) != 0 || len(access.Scopes) != 0 || !access.Suspended {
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

func registerWorkspace(t *testing.T) {
	t.Helper()

	constants.SCOPE_TYPES = []string{"workspace"}
	t.Cleanup(func() { constants.SCOPE_TYPES = []string{} })
}

func seedScoped(t *testing.T, db *gorm.DB) (models.User, models.Role, models.Role) {
	t.Helper()
	testdb.Seed(t, db)

	user := models.User{Email: "scoped@example.com", PasswordHash: "x", FullName: "Scoped"}
	db.Create(&user)

	viewer := models.Role{Name: "Viewer", ScopeType: "workspace"}
	editor := models.Role{Name: "Editor", ScopeType: "workspace"}
	db.Create(&viewer)
	db.Create(&editor)
	db.Create(&models.Permission{Key: "ws_read", Resource: "ws", Category: "ws", ScopeType: "workspace", Name: "Read"})
	db.Create(&models.Permission{Key: "ws_write", Resource: "ws", Category: "ws", ScopeType: "workspace", Name: "Write"})
	db.Create(&models.RolePermission{RoleID: viewer.ID, PermissionKey: "ws_read"})
	db.Create(&models.RolePermission{RoleID: editor.ID, PermissionKey: "ws_write"})

	return user, viewer, editor
}

func TestGetUserAccessWithGlobalAndTwoScopes(t *testing.T) {
	registerWorkspace(t)
	db := testdb.Open(t)
	repo := repositoryRolePermissions.NewRolePermissionsRepositories(&databases.DatabaseInstance{MainDB: db})
	user, viewer, editor := seedScoped(t, db)

	var globalEditorID string
	db.Model(&models.Role{}).Where("key = ?", "editor").Pluck("id", &globalEditorID)
	db.Create(&models.UserRole{UserID: user.ID, RoleID: globalEditorID})
	db.Create(&models.UserRole{UserID: user.ID, RoleID: viewer.ID, ScopeID: "w1"})
	db.Create(&models.UserRole{UserID: user.ID, RoleID: editor.ID, ScopeID: "w2"})
	db.Create(&models.UserRole{UserID: user.ID, RoleID: viewer.ID, ScopeID: "w2"})

	access, err := repo.GetUserAccess(context.Background(), user.ID)
	if err != nil {
		t.Fatal(err)
	}

	if got := access.Global.Keys(); !slices.Equal(got, []string{constants.PERMISSION_ADMIN_DASHBOARD_ACCESS}) {
		t.Errorf("global = %v", got)
	}
	if got := access.Scopes["workspace"]["w1"].Keys(); !slices.Equal(got, []string{"ws_read"}) {
		t.Errorf("w1 = %v", got)
	}
	if got := access.Scopes["workspace"]["w2"].Keys(); !slices.Equal(got, []string{"ws_read", "ws_write"}) {
		t.Errorf("w2 = %v", got)
	}
	if got := access.In("workspace", "w1").Keys(); !slices.Equal(got, []string{constants.PERMISSION_ADMIN_DASHBOARD_ACCESS, "ws_read"}) {
		t.Errorf("effective w1 = %v", got)
	}
}

func TestReplaceUserRolesTouchesOnlyOneScope(t *testing.T) {
	registerWorkspace(t)
	db := testdb.Open(t)
	repo := repositoryRolePermissions.NewRolePermissionsRepositories(&databases.DatabaseInstance{MainDB: db})
	user, viewer, editor := seedScoped(t, db)
	ctx := context.Background()

	var memberID string
	db.Model(&models.Role{}).Where("key = ?", "member").Pluck("id", &memberID)
	if err := repo.ReplaceUserRoles(ctx, user.ID, "global", "", []string{memberID}, nil); err != nil {
		t.Fatal(err)
	}
	if err := repo.ReplaceUserRoles(ctx, user.ID, "workspace", "w1", []string{viewer.ID}, nil); err != nil {
		t.Fatal(err)
	}
	if err := repo.ReplaceUserRoles(ctx, user.ID, "workspace", "w2", []string{viewer.ID}, nil); err != nil {
		t.Fatal(err)
	}
	if err := repo.ReplaceUserRoles(ctx, user.ID, "workspace", "w1", []string{editor.ID}, nil); err != nil {
		t.Fatal(err)
	}

	roles, err := repo.GetUserRoles(ctx, user.ID)
	if err != nil {
		t.Fatal(err)
	}
	got := map[string]string{}
	for _, role := range roles {
		got[role.ScopeID+"|"+role.Name] = role.ScopeType
	}
	want := map[string]string{"|Member": "global", "w1|Editor": "workspace", "w2|Viewer": "workspace"}
	if len(got) != len(want) {
		t.Fatalf("roles = %v, want %v", got, want)
	}
	for k, v := range want {
		if got[k] != v {
			t.Errorf("roles = %v, want %v", got, want)
		}
	}

	if err := repo.ReplaceUserRoles(ctx, user.ID, "workspace", "w1", nil, nil); err != nil {
		t.Fatal(err)
	}
	roles, _ = repo.GetUserRoles(ctx, user.ID)
	if len(roles) != 2 {
		t.Errorf("an empty list removes the user from that scope only, got %d roles", len(roles))
	}
}

func TestListRolesFiltersByScopeType(t *testing.T) {
	registerWorkspace(t)
	db := testdb.Open(t)
	repo := repositoryRolePermissions.NewRolePermissionsRepositories(&databases.DatabaseInstance{MainDB: db})
	seedScoped(t, db)

	all, _ := repo.ListRoles(context.Background(), "")
	scoped, _ := repo.ListRoles(context.Background(), "workspace")
	global, _ := repo.ListRoles(context.Background(), "global")
	if len(all) != 6 || len(scoped) != 2 || len(global) != 4 {
		t.Errorf("all=%d scoped=%d global=%d", len(all), len(scoped), len(global))
	}
}
