package accounts_test

import (
	"context"
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/infrastructures/databases/postgres/testdb"
	"slices"
	"strings"
	"testing"
	"time"

	"gorm.io/gorm"
)

func superadminConfig(email, password, name string) models.SuperadminConfig {
	return models.SuperadminConfig{Email: email, Password: password, Name: name}
}

func runSync(t *testing.T, db *gorm.DB, config models.SuperadminConfig) (*fixture, error) {
	t.Helper()

	f := newFixtureOnDB(t, db, config, false)
	return f, f.uc.SyncSuperadmin(context.Background())
}

func mustSync(t *testing.T, db *gorm.DB, config models.SuperadminConfig) *fixture {
	t.Helper()

	f, err := runSync(t, db, config)
	if err != nil {
		t.Fatalf("sync: %v", err)
	}

	return f
}

func systemUser(t *testing.T, f *fixture) *models.User {
	t.Helper()

	user, err := f.users.GetSystemUser(context.Background())
	if err != nil {
		t.Fatal(err)
	}

	return user
}

func rolesOf(t *testing.T, db *gorm.DB, userID string) []string {
	t.Helper()

	var keys []string
	db.Raw(`SELECT r.key FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = ? ORDER BY 1`, userID).Scan(&keys)

	return keys
}

func newDB(t *testing.T) *gorm.DB {
	t.Helper()

	db := testdb.Open(t)
	testdb.Seed(t, db)

	return db
}

func TestSuperadminIsCreatedFromEnv(t *testing.T) {
	db := newDB(t)

	f := mustSync(t, db, superadminConfig("Root@Example.com", "the root password", "Root Admin"))
	user := systemUser(t, f)

	if !user.IsSystem || user.Email != "root@example.com" || user.FullName != "Root Admin" || user.EmailVerifiedAt == nil || user.SuspendedAt != nil {
		t.Errorf("unexpected account: %+v", user)
	}
	if !slices.Equal(rolesOf(t, db, user.ID), []string{"superadmin"}) {
		t.Errorf("roles = %v", rolesOf(t, db, user.ID))
	}
	if f.passwordHash.Compare(user.PasswordHash, "the root password") != nil {
		t.Error("the stored password must match the env password")
	}
	if logs := f.logs(); strings.Contains(logs, "the root password") || !strings.Contains(logs, "Superadmin created") {
		t.Errorf("logs must report the sync and never the password: %s", logs)
	}
}

func TestSuperadminSyncIsIdempotent(t *testing.T) {
	db := newDB(t)
	first := systemUser(t, mustSync(t, db, superadminConfig("root@example.com", "the root password", "Root")))

	f := mustSync(t, db, superadminConfig("root@example.com", "the root password", "Root"))
	second := systemUser(t, f)

	if first.ID != second.ID || first.PasswordHash != second.PasswordHash {
		t.Error("a plain restart must change nothing")
	}
	var users int64
	db.Model(&models.User{}).Count(&users)
	if users != 1 {
		t.Errorf("users = %d, want 1", users)
	}
}

func TestSuperadminNotCreatedWithoutPassword(t *testing.T) {
	db := newDB(t)

	f := mustSync(t, db, superadminConfig("root@example.com", "", ""))

	if _, err := f.users.GetSystemUser(context.Background()); err == nil {
		t.Error("no account may be created without a password")
	}
}

func TestSuperadminWeakPasswordStopsStartupWithoutEchoingIt(t *testing.T) {
	db := newDB(t)

	f, err := runSync(t, db, superadminConfig("root@example.com", "short", ""))

	if err == nil || !strings.Contains(err.Error(), "password policy") || strings.Contains(err.Error(), "short\"") {
		t.Errorf("got %v", err)
	}
	f.logs()
}

func TestSuperadminEmailChangeKeepsTheSameAccount(t *testing.T) {
	db := newDB(t)
	first := systemUser(t, mustSync(t, db, superadminConfig("old@example.com", "the root password", "Root")))

	f := mustSync(t, db, superadminConfig("new@example.com", "the root password", "Root"))
	second := systemUser(t, f)

	if second.ID != first.ID || second.Email != "new@example.com" {
		t.Errorf("the same row must get the new email: %+v", second)
	}
}

func TestSuperadminEmailCollisionFailsAndNeverMerges(t *testing.T) {
	db := newDB(t)
	f := mustSync(t, db, superadminConfig("root@example.com", "the root password", "Root"))
	f.createUser(t, "taken@example.com", "correct horse")

	_, err := runSync(t, db, superadminConfig("taken@example.com", "the root password", "Root"))

	if err == nil || !strings.Contains(err.Error(), "never merged") {
		t.Fatalf("got %v", err)
	}
	if user := systemUser(t, f); user.Email != "root@example.com" {
		t.Errorf("the superadmin email must be untouched, got %s", user.Email)
	}

	other, _ := f.users.GetByEmail(context.Background(), "taken@example.com")
	if other.IsSystem {
		t.Error("the other account must not become the superadmin")
	}
}

func TestSuperadminEmailCollisionOnCreateFails(t *testing.T) {
	db := newDB(t)
	f := newFixtureOnDB(t, db, models.SuperadminConfig{}, false)
	f.createUser(t, "taken@example.com", "correct horse")

	_, err := runSync(t, db, superadminConfig("taken@example.com", "the root password", ""))

	if err == nil || !strings.Contains(err.Error(), "never merged") {
		t.Errorf("got %v", err)
	}
}

func TestSuperadminPasswordChangeRevokesSessions(t *testing.T) {
	db := newDB(t)
	f := mustSync(t, db, superadminConfig("root@example.com", "the root password", "Root"))
	session := f.createSession(t, systemUser(t, f).ID)

	same := mustSync(t, db, superadminConfig("root@example.com", "the root password", "Root"))
	if same.isRevoked(t, session.ID) {
		t.Error("an unchanged password must not revoke sessions")
	}

	changed := mustSync(t, db, superadminConfig("root@example.com", "a different password", "Root"))
	if !changed.isRevoked(t, session.ID) {
		t.Error("a new password must revoke every session")
	}
	if changed.passwordHash.Compare(systemUser(t, changed).PasswordHash, "a different password") != nil {
		t.Error("the new password must be stored")
	}
}

func TestSuperadminUnsetPasswordKeepsTheStoredOne(t *testing.T) {
	db := newDB(t)
	f := mustSync(t, db, superadminConfig("root@example.com", "the root password", "Root"))
	session := f.createSession(t, systemUser(t, f).ID)

	after := mustSync(t, db, superadminConfig("root@example.com", "", "Root"))

	if after.passwordHash.Compare(systemUser(t, after).PasswordHash, "the root password") != nil {
		t.Error("the stored password must stay")
	}
	if after.isRevoked(t, session.ID) {
		t.Error("sessions must stay")
	}
}

func TestSuperadminNameChange(t *testing.T) {
	db := newDB(t)
	mustSync(t, db, superadminConfig("root@example.com", "the root password", "Root"))

	f := mustSync(t, db, superadminConfig("root@example.com", "", "Renamed"))

	if systemUser(t, f).FullName != "Renamed" {
		t.Error("the name must follow SUPERADMIN_NAME")
	}
}

func TestSuperadminUnsetEmailDisablesAndSettingItAgainReEnables(t *testing.T) {
	db := newDB(t)
	f := mustSync(t, db, superadminConfig("root@example.com", "the root password", "Root"))
	original := systemUser(t, f)
	session := f.createSession(t, original.ID)

	disabled := mustSync(t, db, superadminConfig("", "", ""))
	user := systemUser(t, disabled)
	if user.SuspendedAt == nil || !user.IsSystem || user.ID != original.ID {
		t.Errorf("the account must be suspended but kept: %+v", user)
	}
	if !disabled.isRevoked(t, session.ID) {
		t.Error("sessions must be revoked")
	}

	again := mustSync(t, db, superadminConfig("", "", ""))
	if systemUser(t, again).SuspendedAt == nil {
		t.Error("a second restart keeps it disabled")
	}

	enabled := mustSync(t, db, superadminConfig("root@example.com", "", "Root"))
	user = systemUser(t, enabled)
	if user.SuspendedAt != nil || user.ID != original.ID {
		t.Errorf("setting the email again must re-enable the same account: %+v", user)
	}
}

func TestSuperadminUnsetEmailWithNoAccountIsANoOp(t *testing.T) {
	db := newDB(t)

	f := mustSync(t, db, superadminConfig("", "", ""))

	if _, err := f.users.GetSystemUser(context.Background()); err == nil {
		t.Error("nothing may be created")
	}
}

func TestSuperadminRoleAndVerifiedAreEnsured(t *testing.T) {
	db := newDB(t)
	f := mustSync(t, db, superadminConfig("root@example.com", "the root password", "Root"))
	user := systemUser(t, f)
	db.Exec(`DELETE FROM user_roles WHERE user_id = ?`, user.ID)
	f.users.Update(context.Background(), user.ID, map[string]any{"email_verified_at": nil, "suspended_at": time.Now()})

	after := mustSync(t, db, superadminConfig("root@example.com", "", "Root"))
	fixed := systemUser(t, after)

	if fixed.EmailVerifiedAt == nil || fixed.SuspendedAt != nil {
		t.Errorf("must be verified and not suspended: %+v", fixed)
	}
	if !slices.Equal(rolesOf(t, db, fixed.ID), []string{"superadmin"}) {
		t.Errorf("roles = %v", rolesOf(t, db, fixed.ID))
	}
}
