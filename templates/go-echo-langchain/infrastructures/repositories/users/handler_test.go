package users_test

import (
	"context"
	"errors"
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/infrastructures/databases"
	"go-serviceboilerplate/infrastructures/databases/postgres/testdb"
	repositoryUsers "go-serviceboilerplate/infrastructures/repositories/users"
	"slices"
	"testing"

	"gorm.io/gorm"
)

func newRepo(t *testing.T) (*repositoryUsers.UsersRepositories, *gorm.DB) {
	t.Helper()

	db := testdb.Open(t)
	testdb.Seed(t, db)

	return repositoryUsers.NewUsersRepositories(&databases.DatabaseInstance{MainDB: db}), db
}

func roleKeysOf(t *testing.T, db *gorm.DB, userID string) []string {
	t.Helper()

	var keys []string
	err := db.Raw(`SELECT r.key FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = ? ORDER BY 1`, userID).Scan(&keys).Error
	if err != nil {
		t.Fatal(err)
	}

	return keys
}

func TestCreateGivesMemberRoleAndNormalisesEmail(t *testing.T) {
	repo, db := newRepo(t)
	ctx := context.Background()

	user := &models.User{Email: "  Jane@Example.COM ", PasswordHash: "hash", FullName: "Jane"}
	if err := repo.Create(ctx, user); err != nil {
		t.Fatal(err)
	}

	if user.ID == "" || user.Email != "jane@example.com" {
		t.Errorf("unexpected user: %+v", user)
	}
	if got := roleKeysOf(t, db, user.ID); !slices.Equal(got, []string{"member"}) {
		t.Errorf("roles = %v, want [member]", got)
	}
}

func TestCreateWithExplicitRoles(t *testing.T) {
	repo, db := newRepo(t)

	user := &models.User{Email: "root@example.com", PasswordHash: "hash", FullName: "Root", IsSystem: true}
	if err := repo.Create(context.Background(), user, "superadmin", "superadmin"); err != nil {
		t.Fatal(err)
	}

	if got := roleKeysOf(t, db, user.ID); !slices.Equal(got, []string{"superadmin"}) {
		t.Errorf("roles = %v, want [superadmin]", got)
	}
}

func TestCreateUnknownRoleRollsBack(t *testing.T) {
	repo, db := newRepo(t)

	err := repo.Create(context.Background(), &models.User{Email: "x@example.com", PasswordHash: "h", FullName: "X"}, "no-such-role")
	if err == nil {
		t.Fatal("an unknown role must fail")
	}

	var users int64
	db.Model(&models.User{}).Count(&users)
	if users != 0 {
		t.Errorf("the user must not be saved without its role, got %d users", users)
	}
}

func TestCreateDuplicateEmailAnyCaseConflicts(t *testing.T) {
	repo, _ := newRepo(t)
	ctx := context.Background()

	if err := repo.Create(ctx, &models.User{Email: "dup@example.com", PasswordHash: "h", FullName: "A"}); err != nil {
		t.Fatal(err)
	}

	for _, email := range []string{"dup@example.com", "DUP@EXAMPLE.COM", " Dup@Example.com "} {
		err := repo.Create(ctx, &models.User{Email: email, PasswordHash: "h", FullName: "B"})
		if !errors.Is(err, models.ErrEmailAlreadyRegistered) {
			t.Errorf("%q: got %v, want ErrEmailAlreadyRegistered", email, err)
		}
	}
}

func TestSecondSystemUserIsNotAnEmailConflict(t *testing.T) {
	repo, _ := newRepo(t)
	ctx := context.Background()

	if err := repo.Create(ctx, &models.User{Email: "a@example.com", PasswordHash: "h", FullName: "A", IsSystem: true}); err != nil {
		t.Fatal(err)
	}

	err := repo.Create(ctx, &models.User{Email: "b@example.com", PasswordHash: "h", FullName: "B", IsSystem: true})
	if err == nil || errors.Is(err, models.ErrEmailAlreadyRegistered) {
		t.Errorf("a second system user must fail, but not as an email conflict: %v", err)
	}
}

func TestGetUsers(t *testing.T) {
	repo, _ := newRepo(t)
	ctx := context.Background()

	user := &models.User{Email: "get@example.com", PasswordHash: "h", FullName: "Get"}
	repo.Create(ctx, user)

	byID, err := repo.GetByID(ctx, user.ID)
	if err != nil || byID.Email != "get@example.com" {
		t.Errorf("GetByID: %+v, %v", byID, err)
	}
	byEmail, err := repo.GetByEmail(ctx, "GET@example.com")
	if err != nil || byEmail.ID != user.ID {
		t.Errorf("GetByEmail is case-insensitive: %+v, %v", byEmail, err)
	}
	if _, err := repo.GetByEmail(ctx, "nobody@example.com"); !errors.Is(err, models.ErrUserNotFound) {
		t.Errorf("got %v, want ErrUserNotFound", err)
	}
	if _, err := repo.GetByID(ctx, "01a27074-0a3e-7225-af5a-5730c1b88ff0"); !errors.Is(err, models.ErrUserNotFound) {
		t.Errorf("got %v, want ErrUserNotFound", err)
	}
}

func TestGetSystemUser(t *testing.T) {
	repo, _ := newRepo(t)
	ctx := context.Background()

	if _, err := repo.GetSystemUser(ctx); !errors.Is(err, models.ErrUserNotFound) {
		t.Errorf("no system user yet: got %v", err)
	}

	repo.Create(ctx, &models.User{Email: "regular@example.com", PasswordHash: "h", FullName: "R"})
	root := &models.User{Email: "root@example.com", PasswordHash: "h", FullName: "Root", IsSystem: true}
	repo.Create(ctx, root, "superadmin")

	got, err := repo.GetSystemUser(ctx)
	if err != nil || got.ID != root.ID {
		t.Errorf("got %+v, %v", got, err)
	}
}

func TestUpdate(t *testing.T) {
	repo, _ := newRepo(t)
	ctx := context.Background()

	a := &models.User{Email: "a@example.com", PasswordHash: "h", FullName: "A"}
	b := &models.User{Email: "b@example.com", PasswordHash: "h", FullName: "B"}
	repo.Create(ctx, a)
	repo.Create(ctx, b)

	if err := repo.Update(ctx, a.ID, map[string]any{"full_name": "Alice", "email": "Alice@Example.com"}); err != nil {
		t.Fatal(err)
	}
	got, _ := repo.GetByID(ctx, a.ID)
	if got.FullName != "Alice" || got.Email != "alice@example.com" {
		t.Errorf("update not applied or email not normalised: %+v", got)
	}

	if err := repo.Update(ctx, a.ID, map[string]any{"email": "B@example.com"}); !errors.Is(err, models.ErrEmailAlreadyRegistered) {
		t.Errorf("got %v, want ErrEmailAlreadyRegistered", err)
	}
	if err := repo.Update(ctx, "01a27074-0a3e-7225-af5a-5730c1b88ff0", map[string]any{"full_name": "x"}); !errors.Is(err, models.ErrUserNotFound) {
		t.Errorf("got %v, want ErrUserNotFound", err)
	}
	if err := repo.Update(ctx, a.ID, nil); err != nil {
		t.Errorf("an empty update is a no-op: %v", err)
	}
}

func TestList(t *testing.T) {
	repo, _ := newRepo(t)
	ctx := context.Background()

	for _, email := range []string{"c@example.com", "a@example.com", "b@other.org"} {
		repo.Create(ctx, &models.User{Email: email, PasswordHash: "h", FullName: email})
	}

	users, meta, err := repo.List(ctx, &models.Queries{Limit: 2, Page: 1, Sorters: []string{"email"}})
	if err != nil {
		t.Fatal(err)
	}
	if len(users) != 2 || users[0].Email != "a@example.com" || meta.TotalCount != 3 || meta.TotalPage != 2 {
		t.Errorf("unexpected page: %d users, first %q, meta %+v", len(users), users[0].Email, meta)
	}

	filtered, meta, err := repo.List(ctx, &models.Queries{Filters: []models.FilterQueries{{Column: "email", Operator: models.OpEndsWith, Value: "example.com"}}})
	if err != nil {
		t.Fatal(err)
	}
	if len(filtered) != 2 || meta.TotalCount != 2 {
		t.Errorf("filter: %d users, meta %+v", len(filtered), meta)
	}
}
