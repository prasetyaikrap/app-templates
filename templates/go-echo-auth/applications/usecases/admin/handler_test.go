package admin_test

import (
	"context"
	"errors"
	"go-serviceboilerplate/commons/constants"
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/commons/utils"
	"go-serviceboilerplate/infrastructures/configurations"
	"go-serviceboilerplate/infrastructures/databases"
	"go-serviceboilerplate/infrastructures/databases/postgres/testdb"
	"go-serviceboilerplate/infrastructures/mailers"
	"go-serviceboilerplate/infrastructures/oauth_clients"
	repositoryOAuth "go-serviceboilerplate/infrastructures/repositories/oauth"
	repositoryRolePermissions "go-serviceboilerplate/infrastructures/repositories/role_permissions"
	repositoryUserTokens "go-serviceboilerplate/infrastructures/repositories/user_tokens"
	repositoryUsers "go-serviceboilerplate/infrastructures/repositories/users"
	"go-serviceboilerplate/infrastructures/security"
	"strings"
	"testing"
	"time"

	usecaseAccounts "go-serviceboilerplate/applications/usecases/accounts"
	usecaseAdmin "go-serviceboilerplate/applications/usecases/admin"

	"gorm.io/gorm"
)

const clientsJSON = `[{"client_id": "web", "name": "Web app", "verify_email_url": "https://app.example.com/verify-email", "reset_password_url": "https://app.example.com/reset-password"}]`

type fakeMailer struct {
	enabled bool
	sent    chan models.EmailMessage
}

func (m *fakeMailer) Send(_ context.Context, msg models.EmailMessage) error {
	m.sent <- msg
	return nil
}

func (m *fakeMailer) Enabled() bool { return m.enabled }

var _ mailers.Mailer = (*fakeMailer)(nil)

type fixture struct {
	uc           *usecaseAdmin.AdminUsecase
	db           *gorm.DB
	mailer       *fakeMailer
	users        *repositoryUsers.UsersRepositories
	roles        *repositoryRolePermissions.RolePermissionsRepositories
	oauth        *repositoryOAuth.OAuthRepositories
	passwordHash *security.PasswordHashSecurity
}

func newFixture(t *testing.T, mailEnabled bool, superadmin models.SuperadminConfig) *fixture {
	t.Helper()

	db := testdb.Open(t)
	testdb.Seed(t, db)

	configs := &configurations.Configs{
		Envs: &models.ENVConfig{Auth: models.AuthConfig{
			JWTSecret: "0123456789abcdef0123456789abcdef", Issuer: "iss", Audience: "aud",
			AccessTokenTTL: 10 * time.Minute, BcryptCost: 10, Superadmin: superadmin,
		}},
		Logger: configurations.NewSlogLogger(),
	}
	dbInstances := &databases.DatabaseInstance{MainDB: db}
	registry, err := oauth_clients.ParseRegistry([]byte(clientsJSON), nil)
	if err != nil {
		t.Fatal(err)
	}

	f := &fixture{
		db:           db,
		mailer:       &fakeMailer{enabled: mailEnabled, sent: make(chan models.EmailMessage, 10)},
		users:        repositoryUsers.NewUsersRepositories(dbInstances),
		roles:        repositoryRolePermissions.NewRolePermissionsRepositories(dbInstances),
		oauth:        repositoryOAuth.NewOAuthRepositories(dbInstances),
		passwordHash: security.NewPasswordHashSecurity(configs),
	}
	userTokens := repositoryUserTokens.NewUserTokensRepositories(dbInstances)
	accounts := usecaseAccounts.NewAccountsUsecase(configs, registry, f.mailer, f.users, f.oauth, userTokens, f.roles, f.passwordHash)
	if superadmin.Email != "" {
		if err := accounts.SyncSuperadmin(context.Background()); err != nil {
			t.Fatal(err)
		}
	}
	f.uc = usecaseAdmin.NewAdminUsecase(configs, accounts, f.users, f.roles, f.oauth)

	return f
}

func (f *fixture) createUser(t *testing.T, email string, roleKeys ...string) *models.User {
	t.Helper()

	hash, err := f.passwordHash.Hash("a-long-enough-password")
	if err != nil {
		t.Fatal(err)
	}
	user := &models.User{Email: email, PasswordHash: hash, FullName: "Test User"}
	if err := f.users.Create(context.Background(), user, roleKeys...); err != nil {
		t.Fatal(err)
	}

	return user
}

func (f *fixture) roleID(t *testing.T, key string) string {
	t.Helper()

	var role models.Role
	if err := f.db.First(&role, "key = ?", key).Error; err != nil {
		t.Fatal(err)
	}

	return role.ID
}

func (f *fixture) session(t *testing.T, userID string) *models.OAuthSession {
	t.Helper()

	session := &models.OAuthSession{UserID: userID, ClientID: "web", RefreshTokenHash: security.HashToken(userID), ExpiresAt: time.Now().Add(time.Hour)}
	if err := f.oauth.CreateSession(context.Background(), session); err != nil {
		t.Fatal(err)
	}

	return session
}

func actorCtx(userID string, permissions ...string) context.Context {
	claims := &models.AccessTokenClaims{ClientID: "web", SessionID: "sid"}
	claims.Subject = userID
	ctx := utils.WithAccessTokenClaims(context.Background(), claims)

	return utils.WithUserAccess(ctx, &models.UserAccess{Global: models.NewPermissionSet(permissions...)})
}

func allPermissions() []string {
	keys := make([]string, 0, len(constants.PERMISSION_CATALOG))
	for _, permission := range constants.PERMISSION_CATALOG {
		keys = append(keys, permission.Key)
	}

	return keys
}

func statusOf(t *testing.T, err error) int {
	t.Helper()

	var exception *utils.Exceptions
	if !errors.As(err, &exception) {
		t.Fatalf("expected an *utils.Exceptions, got %v", err)
	}

	return exception.Code
}

func roleKeysOf(user *models.AdminUserResponse) []string {
	var keys []string
	for _, role := range user.Roles {
		keys = append(keys, role.Name)
	}

	return keys
}

func TestSystemRolesAreReadOnly(t *testing.T) {
	f := newFixture(t, false, models.SuperadminConfig{})
	admin := f.createUser(t, "admin@example.com", constants.ROLE_ADMIN)
	ctx := actorCtx(admin.ID, allPermissions()...)

	name := "Renamed"
	_, err := f.uc.UpdateRole(ctx, models.UpdateRoleRequest{RoleParam: models.RoleParam{ID: f.roleID(t, constants.ROLE_EDITOR)}, Name: &name})
	if statusOf(t, err) != 403 {
		t.Errorf("editing a system role: %v", err)
	}
	if statusOf(t, f.uc.DeleteRole(ctx, f.roleID(t, constants.ROLE_EDITOR))) != 403 {
		t.Error("deleting a system role must be 403")
	}
}

func TestRoleLifecycle(t *testing.T) {
	f := newFixture(t, false, models.SuperadminConfig{})
	admin := f.createUser(t, "admin@example.com", constants.ROLE_ADMIN)
	ctx := actorCtx(admin.ID, allPermissions()...)

	role, err := f.uc.CreateRole(ctx, models.CreateRoleRequest{Name: " Support ", Permissions: []string{constants.PERMISSION_USER_MANAGEMENT_ACCESS}})
	if err != nil {
		t.Fatal(err)
	}
	if role.Name != "Support" || role.IsSystem || len(role.Permissions) != 1 {
		t.Errorf("unexpected role: %+v", role)
	}

	_, err = f.uc.CreateRole(ctx, models.CreateRoleRequest{Name: "Support"})
	if statusOf(t, err) != 409 {
		t.Errorf("duplicate name: %v", err)
	}
	_, err = f.uc.CreateRole(ctx, models.CreateRoleRequest{Name: "Bad", Permissions: []string{"does_not_exist"}})
	if statusOf(t, err) != 400 {
		t.Errorf("unknown permission: %v", err)
	}

	perms := []string{constants.PERMISSION_USER_MANAGEMENT_ACCESS, constants.PERMISSION_RBAC_ACCESS}
	updated, err := f.uc.UpdateRole(ctx, models.UpdateRoleRequest{RoleParam: models.RoleParam{ID: role.ID}, Permissions: &perms})
	if err != nil || len(updated.Permissions) != 2 {
		t.Fatalf("update: %v %+v", err, updated)
	}

	member := f.createUser(t, "member@example.com")
	if _, err := f.uc.ReplaceUserRoles(ctx, models.AdminReplaceRolesRequest{AdminUserParam: models.AdminUserParam{ID: member.ID}, RoleIDs: []string{role.ID}}); err != nil {
		t.Fatal(err)
	}
	if statusOf(t, f.uc.DeleteRole(ctx, role.ID)) != 409 {
		t.Error("deleting a role in use must be 409")
	}

	if _, err := f.uc.ReplaceUserRoles(ctx, models.AdminReplaceRolesRequest{AdminUserParam: models.AdminUserParam{ID: member.ID}, RoleIDs: []string{f.roleID(t, constants.ROLE_MEMBER)}}); err != nil {
		t.Fatal(err)
	}
	if err := f.uc.DeleteRole(ctx, role.ID); err != nil {
		t.Errorf("deleting an unused role: %v", err)
	}
	if _, err := f.uc.GetRole(ctx, role.ID); statusOf(t, err) != 404 {
		t.Errorf("deleted role: %v", err)
	}
}

func TestRolesCannotGrantMoreThanTheActorHolds(t *testing.T) {
	f := newFixture(t, false, models.SuperadminConfig{})
	actor := f.createUser(t, "rbac@example.com")
	ctx := actorCtx(actor.ID, constants.PERMISSION_RBAC_CREATE, constants.PERMISSION_RBAC_MODIFY, constants.PERMISSION_RBAC_ACCESS)

	_, err := f.uc.CreateRole(ctx, models.CreateRoleRequest{Name: "Escalate", Permissions: []string{constants.PERMISSION_USER_MANAGEMENT_ASSIGN_ROLE}})
	if statusOf(t, err) != 403 {
		t.Errorf("create with a permission the actor lacks: %v", err)
	}

	role, err := f.uc.CreateRole(ctx, models.CreateRoleRequest{Name: "Ok", Permissions: []string{constants.PERMISSION_RBAC_ACCESS}})
	if err != nil {
		t.Fatal(err)
	}
	perms := []string{constants.PERMISSION_RBAC_ACCESS, constants.PERMISSION_USER_MANAGEMENT_MODIFY}
	_, err = f.uc.UpdateRole(ctx, models.UpdateRoleRequest{RoleParam: models.RoleParam{ID: role.ID}, Permissions: &perms})
	if statusOf(t, err) != 403 {
		t.Errorf("update adding a permission the actor lacks: %v", err)
	}
}

func TestRoleChangesNeedTheActorToHoldTheRolePermissions(t *testing.T) {
	f := newFixture(t, false, models.SuperadminConfig{})
	target := f.createUser(t, "target@example.com")
	helper := f.createUser(t, "helper@example.com", constants.ROLE_ADMIN)

	limited := actorCtx(helper.ID, constants.PERMISSION_USER_MANAGEMENT_ASSIGN_ROLE, constants.PERMISSION_ADMIN_DASHBOARD_ACCESS)
	request := func(key string) models.AdminReplaceRolesRequest {
		return models.AdminReplaceRolesRequest{AdminUserParam: models.AdminUserParam{ID: target.ID}, RoleIDs: []string{f.roleID(t, key)}}
	}

	if _, err := f.uc.ReplaceUserRoles(limited, request(constants.ROLE_ADMIN)); statusOf(t, err) != 403 {
		t.Errorf("appointing an admin without holding every admin permission: %v", err)
	}
	got, err := f.uc.ReplaceUserRoles(limited, request(constants.ROLE_EDITOR))
	if err != nil || len(got.Roles) != 1 {
		t.Fatalf("appointing an editor: %v %+v", err, got)
	}

	full := actorCtx(helper.ID, allPermissions()...)
	if _, err := f.uc.ReplaceUserRoles(full, request(constants.ROLE_ADMIN)); err != nil {
		t.Errorf("an admin can appoint an admin: %v", err)
	}
}

func TestSuperadminRoleIsNotAssignable(t *testing.T) {
	f := newFixture(t, false, models.SuperadminConfig{})
	admin := f.createUser(t, "admin@example.com", constants.ROLE_ADMIN)
	target := f.createUser(t, "target@example.com")

	_, err := f.uc.ReplaceUserRoles(actorCtx(admin.ID, allPermissions()...), models.AdminReplaceRolesRequest{
		AdminUserParam: models.AdminUserParam{ID: target.ID}, RoleIDs: []string{f.roleID(t, constants.ROLE_SUPERADMIN)},
	})
	if statusOf(t, err) != 403 {
		t.Errorf("got %v, want 403", err)
	}
}

func TestReplaceRolesUnknownRoleAndUser(t *testing.T) {
	f := newFixture(t, false, models.SuperadminConfig{})
	admin := f.createUser(t, "admin@example.com", constants.ROLE_ADMIN)
	ctx := actorCtx(admin.ID, allPermissions()...)

	_, err := f.uc.ReplaceUserRoles(ctx, models.AdminReplaceRolesRequest{AdminUserParam: models.AdminUserParam{ID: admin.ID}, RoleIDs: []string{"0197a0a0-0000-7000-8000-000000000000"}})
	if statusOf(t, err) != 400 {
		t.Errorf("unknown role: %v", err)
	}
	_, err = f.uc.ReplaceUserRoles(ctx, models.AdminReplaceRolesRequest{AdminUserParam: models.AdminUserParam{ID: "0197a0a0-0000-7000-8000-000000000000"}, RoleIDs: []string{f.roleID(t, constants.ROLE_MEMBER)}})
	if statusOf(t, err) != 404 {
		t.Errorf("unknown user: %v", err)
	}
}

func TestLastAdminGuardWithoutSuperadmin(t *testing.T) {
	f := newFixture(t, false, models.SuperadminConfig{})
	only := f.createUser(t, "only@example.com", constants.ROLE_ADMIN)
	ctx := actorCtx(only.ID, allPermissions()...)
	suspend := true

	_, err := f.uc.ReplaceUserRoles(ctx, models.AdminReplaceRolesRequest{AdminUserParam: models.AdminUserParam{ID: only.ID}, RoleIDs: []string{f.roleID(t, constants.ROLE_MEMBER)}})
	if statusOf(t, err) != 409 {
		t.Errorf("removing the last admin role: %v", err)
	}
	_, err = f.uc.UpdateUser(ctx, models.AdminUpdateUserRequest{AdminUserParam: models.AdminUserParam{ID: only.ID}, Suspended: &suspend})
	if statusOf(t, err) != 409 {
		t.Errorf("suspending the last admin: %v", err)
	}

	second := f.createUser(t, "second@example.com", constants.ROLE_ADMIN)
	if _, err := f.uc.UpdateUser(ctx, models.AdminUpdateUserRequest{AdminUserParam: models.AdminUserParam{ID: only.ID}, Suspended: &suspend}); err != nil {
		t.Errorf("suspending one of two admins: %v", err)
	}
	_ = second
}

func TestLastAdminGuardIsRelaxedWhileTheSuperadminIsActive(t *testing.T) {
	f := newFixture(t, false, models.SuperadminConfig{Email: "root@example.com", Password: "a-long-enough-password", Name: "Root"})
	only := f.createUser(t, "only@example.com", constants.ROLE_ADMIN)
	suspend := true

	if _, err := f.uc.UpdateUser(actorCtx(only.ID, allPermissions()...), models.AdminUpdateUserRequest{AdminUserParam: models.AdminUserParam{ID: only.ID}, Suspended: &suspend}); err != nil {
		t.Errorf("with an active superadmin the last admin may be suspended: %v", err)
	}
}

func TestSuspendingRevokesSessionsAndUnsuspendingWorks(t *testing.T) {
	f := newFixture(t, false, models.SuperadminConfig{})
	admin := f.createUser(t, "admin@example.com", constants.ROLE_ADMIN)
	f.createUser(t, "admin2@example.com", constants.ROLE_ADMIN)
	user := f.createUser(t, "user@example.com")
	session := f.session(t, user.ID)
	ctx := actorCtx(admin.ID, allPermissions()...)
	yes, no := true, false

	got, err := f.uc.UpdateUser(ctx, models.AdminUpdateUserRequest{AdminUserParam: models.AdminUserParam{ID: user.ID}, Suspended: &yes, EmailVerified: &yes})
	if err != nil || !got.Suspended || !got.EmailVerified {
		t.Fatalf("suspend: %v %+v", err, got)
	}
	var stored models.OAuthSession
	f.db.First(&stored, "id = ?", session.ID)
	if stored.RevokedAt == nil {
		t.Error("suspending must revoke the user's sessions")
	}

	got, err = f.uc.UpdateUser(ctx, models.AdminUpdateUserRequest{AdminUserParam: models.AdminUserParam{ID: user.ID}, Suspended: &no})
	if err != nil || got.Suspended {
		t.Errorf("unsuspend: %v %+v", err, got)
	}
}

func TestEnvManagedSuperadminIsLockedAgainstTheAPI(t *testing.T) {
	f := newFixture(t, true, models.SuperadminConfig{Email: "root@example.com", Password: "a-long-enough-password", Name: "Root"})
	admin := f.createUser(t, "admin@example.com", constants.ROLE_ADMIN)
	ctx := actorCtx(admin.ID, allPermissions()...)
	root, err := f.users.GetSystemUser(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	yes := true

	_, err = f.uc.UpdateUser(ctx, models.AdminUpdateUserRequest{AdminUserParam: models.AdminUserParam{ID: root.ID}, Suspended: &yes})
	if statusOf(t, err) != 403 {
		t.Errorf("PATCH: %v", err)
	}
	_, err = f.uc.ReplaceUserRoles(ctx, models.AdminReplaceRolesRequest{AdminUserParam: models.AdminUserParam{ID: root.ID}, RoleIDs: []string{f.roleID(t, constants.ROLE_MEMBER)}})
	if statusOf(t, err) != 403 {
		t.Errorf("roles: %v", err)
	}
	_, err = f.uc.SendPasswordReset(ctx, models.AdminPasswordResetRequest{AdminUserParam: models.AdminUserParam{ID: root.ID}})
	if statusOf(t, err) != 403 {
		t.Errorf("password reset: %v", err)
	}
	_, err = f.uc.RevokeUserSessions(ctx, root.ID)
	if statusOf(t, err) != 403 {
		t.Errorf("revoke sessions: %v", err)
	}
	got, err := f.uc.GetUser(ctx, root.ID)
	if err != nil || !got.IsSystem {
		t.Errorf("viewing it is allowed: %v %+v", err, got)
	}
}

func TestPasswordResetReturnsTheLinkWhenTheMailerIsOff(t *testing.T) {
	f := newFixture(t, false, models.SuperadminConfig{})
	admin := f.createUser(t, "admin@example.com", constants.ROLE_ADMIN)
	user := f.createUser(t, "user@example.com")

	got, err := f.uc.SendPasswordReset(actorCtx(admin.ID, allPermissions()...), models.AdminPasswordResetRequest{AdminUserParam: models.AdminUserParam{ID: user.ID}})
	if err != nil {
		t.Fatal(err)
	}
	if got.Sent || !strings.HasPrefix(got.ResetLink, "https://app.example.com/reset-password?token=") {
		t.Errorf("unexpected response: %+v", got)
	}
}

func TestPasswordResetIsMailedWhenTheMailerIsOn(t *testing.T) {
	f := newFixture(t, true, models.SuperadminConfig{})
	admin := f.createUser(t, "admin@example.com", constants.ROLE_ADMIN)
	user := f.createUser(t, "user@example.com")

	got, err := f.uc.SendPasswordReset(actorCtx(admin.ID, allPermissions()...), models.AdminPasswordResetRequest{AdminUserParam: models.AdminUserParam{ID: user.ID}})
	if err != nil || !got.Sent || got.ResetLink != "" {
		t.Fatalf("unexpected response: %v %+v", err, got)
	}
	select {
	case msg := <-f.mailer.sent:
		if msg.To != "user@example.com" {
			t.Errorf("mail went to %q", msg.To)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("no mail sent")
	}
}

func TestPasswordResetUnknownClient(t *testing.T) {
	f := newFixture(t, false, models.SuperadminConfig{})
	admin := f.createUser(t, "admin@example.com", constants.ROLE_ADMIN)
	user := f.createUser(t, "user@example.com")

	_, err := f.uc.SendPasswordReset(actorCtx(admin.ID, allPermissions()...), models.AdminPasswordResetRequest{AdminUserParam: models.AdminUserParam{ID: user.ID}, ClientID: "nope"})
	if err == nil {
		t.Error("an unknown client_id must fail")
	}
}

func TestRevokeUserSessions(t *testing.T) {
	f := newFixture(t, false, models.SuperadminConfig{})
	admin := f.createUser(t, "admin@example.com", constants.ROLE_ADMIN)
	user := f.createUser(t, "user@example.com")
	f.session(t, user.ID)

	count, err := f.uc.RevokeUserSessions(actorCtx(admin.ID, allPermissions()...), user.ID)
	if err != nil || count != 1 {
		t.Errorf("got %d, %v, want 1", count, err)
	}
}

func TestListAndGetUsers(t *testing.T) {
	f := newFixture(t, false, models.SuperadminConfig{})
	admin := f.createUser(t, "admin@example.com", constants.ROLE_ADMIN)
	f.createUser(t, "user@example.com")
	ctx := actorCtx(admin.ID, allPermissions()...)

	list, meta, err := f.uc.ListUsers(ctx, &models.Queries{Page: 1, Limit: 10})
	if err != nil || len(list) != 2 || meta.TotalCount != 2 {
		t.Fatalf("list: %v %d %+v", err, len(list), meta)
	}
	got, err := f.uc.GetUser(ctx, admin.ID)
	if err != nil || got.Email != "admin@example.com" || len(roleKeysOf(got)) != 1 {
		t.Errorf("get: %v %+v", err, got)
	}
	if _, err := f.uc.GetUser(ctx, "0197a0a0-0000-7000-8000-000000000000"); statusOf(t, err) != 404 {
		t.Errorf("unknown user: %v", err)
	}
}

func TestListPermissionsGroupsByCategory(t *testing.T) {
	f := newFixture(t, false, models.SuperadminConfig{})

	groups, err := f.uc.ListPermissions(context.Background())
	if err != nil || len(groups) == 0 {
		t.Fatalf("%v %v", err, groups)
	}
	total := 0
	for _, group := range groups {
		total += len(group.Permissions)
	}
	if total != len(constants.PERMISSION_CATALOG) {
		t.Errorf("groups hold %d permissions, catalog has %d", total, len(constants.PERMISSION_CATALOG))
	}
}

func TestActorIsRequired(t *testing.T) {
	f := newFixture(t, false, models.SuperadminConfig{})

	_, err := f.uc.CreateRole(context.Background(), models.CreateRoleRequest{Name: "x"})
	if statusOf(t, err) != 403 {
		t.Errorf("no actor: %v", err)
	}
}

func withAccess(ctx context.Context, access *models.UserAccess) context.Context {
	return utils.WithUserAccess(ctx, access)
}
