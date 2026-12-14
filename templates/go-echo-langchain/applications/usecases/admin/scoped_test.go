package admin_test

import (
	"go-serviceboilerplate/commons/constants"
	"go-serviceboilerplate/commons/models"
	"testing"

	"context"
)

type scopedFixture struct {
	*fixture
	viewerID string
	editorID string
}

func newScopedFixture(t *testing.T) *scopedFixture {
	t.Helper()

	constants.SCOPE_TYPES = []string{"workspace"}
	t.Cleanup(func() { constants.SCOPE_TYPES = []string{} })

	f := newFixture(t, false, models.SuperadminConfig{})
	f.db.Create(&models.Permission{Key: "ws_read", Resource: "ws", Category: "ws", ScopeType: "workspace", Name: "Read"})
	f.db.Create(&models.Permission{Key: "ws_write", Resource: "ws", Category: "ws", ScopeType: "workspace", Name: "Write"})

	admin := f.createUser(t, "setup@example.com", constants.ROLE_ADMIN)
	ctx := actorCtx(admin.ID, append(allPermissions(), "ws_read", "ws_write")...)
	viewer, err := f.uc.CreateRole(ctx, models.CreateRoleRequest{ScopeType: "workspace", Name: "Viewer", Permissions: []string{"ws_read"}})
	if err != nil {
		t.Fatal(err)
	}
	editor, err := f.uc.CreateRole(ctx, models.CreateRoleRequest{ScopeType: "workspace", Name: "Editor", Permissions: []string{"ws_read", "ws_write"}})
	if err != nil {
		t.Fatal(err)
	}

	return &scopedFixture{fixture: f, viewerID: viewer.ID, editorID: editor.ID}
}

func TestCreateRoleScopeRules(t *testing.T) {
	f := newScopedFixture(t)
	admin := f.createUser(t, "admin@example.com", constants.ROLE_ADMIN)
	ctx := actorCtx(admin.ID, append(allPermissions(), "ws_read")...)

	role, err := f.uc.CreateRole(ctx, models.CreateRoleRequest{Name: "Plain"})
	if err != nil || role.ScopeType != "global" {
		t.Errorf("default scope type: %v %+v", err, role)
	}
	if _, err := f.uc.CreateRole(ctx, models.CreateRoleRequest{ScopeType: "nope", Name: "X"}); statusOf(t, err) != 400 {
		t.Errorf("unregistered scope type: %v", err)
	}
	if _, err := f.uc.CreateRole(ctx, models.CreateRoleRequest{ScopeType: "workspace", Name: "X", Permissions: []string{constants.PERMISSION_RBAC_ACCESS}}); statusOf(t, err) != 400 {
		t.Errorf("a scoped role cannot hold a global permission: %v", err)
	}
	if _, err := f.uc.CreateRole(ctx, models.CreateRoleRequest{Name: "Wide", Permissions: []string{"ws_read", constants.PERMISSION_RBAC_ACCESS}}); err != nil {
		t.Errorf("a global role may hold a scoped permission: %v", err)
	}
	if _, err := f.uc.CreateRole(ctx, models.CreateRoleRequest{ScopeType: "workspace", Name: "Viewer"}); statusOf(t, err) != 409 {
		t.Errorf("same name in the same scope type: %v", err)
	}
	if _, err := f.uc.CreateRole(ctx, models.CreateRoleRequest{ScopeType: "workspace", Name: "Plain"}); err != nil {
		t.Errorf("same name in another scope type is allowed: %v", err)
	}
}

func TestListRolesFilter(t *testing.T) {
	f := newScopedFixture(t)

	scoped, err := f.uc.ListRoles(context.Background(), "workspace")
	if err != nil || len(scoped) != 2 {
		t.Errorf("scoped = %d, %v", len(scoped), err)
	}
	all, _ := f.uc.ListRoles(context.Background(), "")
	if len(all) != 6 {
		t.Errorf("all = %d", len(all))
	}
	if _, err := f.uc.ListRoles(context.Background(), "nope"); statusOf(t, err) != 400 {
		t.Errorf("unknown scope type: %v", err)
	}
}

func TestReplaceUserRolesInAScope(t *testing.T) {
	f := newScopedFixture(t)
	admin := f.createUser(t, "admin@example.com", constants.ROLE_ADMIN)
	target := f.createUser(t, "target@example.com")
	ctx := actorCtx(admin.ID, append(allPermissions(), "ws_read", "ws_write")...)
	request := func(scopeType, scopeID string, roleIDs ...string) models.AdminReplaceRolesRequest {
		return models.AdminReplaceRolesRequest{AdminUserParam: models.AdminUserParam{ID: target.ID}, ScopeType: scopeType, ScopeID: scopeID, RoleIDs: roleIDs}
	}

	got, err := f.uc.ReplaceUserRoles(ctx, request("workspace", "w1", f.viewerID))
	if err != nil || len(got.Roles) != 2 {
		t.Fatalf("assign in w1: %v %+v", err, got)
	}
	if _, err := f.uc.ReplaceUserRoles(ctx, request("workspace", "w2", f.editorID)); err != nil {
		t.Fatal(err)
	}

	got, err = f.uc.ReplaceUserRoles(ctx, request("workspace", "w1"))
	if err != nil || len(got.Roles) != 2 {
		t.Fatalf("an empty list removes the user from w1 only: %v %+v", err, got)
	}
	for _, role := range got.Roles {
		if role.ScopeID == "w1" {
			t.Errorf("still in w1: %+v", got.Roles)
		}
		if role.ScopeType == "workspace" && role.ScopeID != "w2" {
			t.Errorf("unexpected scoped role %+v", role)
		}
	}
}

func TestReplaceUserRolesScopeValidation(t *testing.T) {
	f := newScopedFixture(t)
	admin := f.createUser(t, "admin@example.com", constants.ROLE_ADMIN)
	target := f.createUser(t, "target@example.com")
	ctx := actorCtx(admin.ID, append(allPermissions(), "ws_read", "ws_write")...)
	member := f.roleID(t, constants.ROLE_MEMBER)

	tests := []struct {
		name string
		req  models.AdminReplaceRolesRequest
	}{
		{"unknown scope type", models.AdminReplaceRolesRequest{ScopeType: "nope", ScopeID: "w1", RoleIDs: []string{f.viewerID}}},
		{"scoped without scope id", models.AdminReplaceRolesRequest{ScopeType: "workspace", RoleIDs: []string{f.viewerID}}},
		{"global with scope id", models.AdminReplaceRolesRequest{ScopeID: "w1", RoleIDs: []string{member}}},
		{"global with no role", models.AdminReplaceRolesRequest{}},
		{"scoped role in the global scope", models.AdminReplaceRolesRequest{RoleIDs: []string{f.viewerID}}},
		{"global role in a scope", models.AdminReplaceRolesRequest{ScopeType: "workspace", ScopeID: "w1", RoleIDs: []string{member}}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			tt.req.AdminUserParam = models.AdminUserParam{ID: target.ID}
			if _, err := f.uc.ReplaceUserRoles(ctx, tt.req); statusOf(t, err) != 400 {
				t.Errorf("got %v, want 400", err)
			}
		})
	}
}

func TestScopedRoleChangeNeedsGlobalPlusScopePermissions(t *testing.T) {
	f := newScopedFixture(t)
	helper := f.createUser(t, "helper@example.com")
	target := f.createUser(t, "target@example.com")
	request := func(scopeID string) models.AdminReplaceRolesRequest {
		return models.AdminReplaceRolesRequest{AdminUserParam: models.AdminUserParam{ID: target.ID}, ScopeType: "workspace", ScopeID: scopeID, RoleIDs: []string{f.editorID}}
	}

	global := actorCtx(helper.ID, constants.PERMISSION_USER_MANAGEMENT_ASSIGN_ROLE)
	if _, err := f.uc.ReplaceUserRoles(global, request("w1")); statusOf(t, err) != 403 {
		t.Errorf("no ws permissions: %v", err)
	}

	access := &models.UserAccess{
		Global: models.NewPermissionSet(constants.PERMISSION_USER_MANAGEMENT_ASSIGN_ROLE),
		Scopes: map[string]map[string]models.PermissionSet{"workspace": {"w1": models.NewPermissionSet("ws_read", "ws_write")}},
	}
	scopedCtx := withAccess(global, access)
	if _, err := f.uc.ReplaceUserRoles(scopedCtx, request("w1")); err != nil {
		t.Errorf("holding the permissions in w1: %v", err)
	}
	if _, err := f.uc.ReplaceUserRoles(scopedCtx, request("w2")); statusOf(t, err) != 403 {
		t.Errorf("permissions of w1 do not count in w2: %v", err)
	}
}

func TestScopedChangesNeverTouchTheLastAdminRule(t *testing.T) {
	f := newScopedFixture(t)
	only := f.createUser(t, "only@example.com", constants.ROLE_ADMIN)
	ctx := actorCtx(only.ID, append(allPermissions(), "ws_read", "ws_write")...)

	if _, err := f.uc.ReplaceUserRoles(ctx, models.AdminReplaceRolesRequest{AdminUserParam: models.AdminUserParam{ID: only.ID}, ScopeType: "workspace", ScopeID: "w1", RoleIDs: []string{f.viewerID}}); err != nil {
		t.Fatalf("a scoped role for the last admin: %v", err)
	}
	if _, err := f.uc.ReplaceUserRoles(ctx, models.AdminReplaceRolesRequest{AdminUserParam: models.AdminUserParam{ID: only.ID}, ScopeType: "workspace", ScopeID: "w1"}); err != nil {
		t.Fatalf("removing the scoped role: %v", err)
	}
	got, err := f.uc.GetUser(ctx, only.ID)
	if err != nil || len(got.Roles) != 1 || *got.Roles[0].Key != constants.ROLE_ADMIN {
		t.Errorf("the admin role is untouched: %v %+v", err, got)
	}
}
