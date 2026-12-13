package user_tokens_test

import (
	"context"
	"errors"
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/infrastructures/databases"
	"go-serviceboilerplate/infrastructures/databases/postgres/testdb"
	repositoryUserTokens "go-serviceboilerplate/infrastructures/repositories/user_tokens"
	"testing"
	"time"

	"gorm.io/gorm"
)

func newRepo(t *testing.T) (*repositoryUserTokens.UserTokensRepositories, *gorm.DB, string) {
	t.Helper()

	db := testdb.Open(t)
	user := models.User{Email: "u@example.com", PasswordHash: "h", FullName: "U"}
	if err := db.Create(&user).Error; err != nil {
		t.Fatal(err)
	}

	return repositoryUserTokens.NewUserTokensRepositories(&databases.DatabaseInstance{MainDB: db}), db, user.ID
}

func token(userID, hash, purpose string, ttl time.Duration) *models.UserToken {
	return &models.UserToken{TokenHash: hash, UserID: userID, Purpose: purpose, ExpiresAt: time.Now().Add(ttl)}
}

func TestConsumeIsSingleUse(t *testing.T) {
	repo, _, userID := newRepo(t)
	ctx := context.Background()

	if err := repo.Create(ctx, token(userID, "h1", models.UserTokenPurposeVerifyEmail, time.Hour)); err != nil {
		t.Fatal(err)
	}

	got, err := repo.Consume(ctx, "h1", models.UserTokenPurposeVerifyEmail)
	if err != nil || got.UserID != userID || got.UsedAt == nil {
		t.Fatalf("first use: %+v, %v", got, err)
	}
	if _, err := repo.Consume(ctx, "h1", models.UserTokenPurposeVerifyEmail); !errors.Is(err, models.ErrUserTokenInvalid) {
		t.Errorf("reuse: got %v, want ErrUserTokenInvalid", err)
	}
}

func TestConsumeWrongPurposeFailsAndKeepsTokenUsable(t *testing.T) {
	repo, _, userID := newRepo(t)
	ctx := context.Background()
	repo.Create(ctx, token(userID, "h1", models.UserTokenPurposeVerifyEmail, time.Hour))

	if _, err := repo.Consume(ctx, "h1", models.UserTokenPurposeResetPassword); !errors.Is(err, models.ErrUserTokenInvalid) {
		t.Errorf("wrong purpose: got %v", err)
	}
	if _, err := repo.Consume(ctx, "h1", models.UserTokenPurposeVerifyEmail); err != nil {
		t.Errorf("a wrong-purpose attempt must not burn the token: %v", err)
	}
}

func TestConsumeExpiredAndUnknownFail(t *testing.T) {
	repo, _, userID := newRepo(t)
	ctx := context.Background()
	repo.Create(ctx, token(userID, "old", models.UserTokenPurposeResetPassword, -time.Hour))

	if _, err := repo.Consume(ctx, "old", models.UserTokenPurposeResetPassword); !errors.Is(err, models.ErrUserTokenInvalid) {
		t.Errorf("expired: got %v", err)
	}
	if _, err := repo.Consume(ctx, "missing", models.UserTokenPurposeResetPassword); !errors.Is(err, models.ErrUserTokenInvalid) {
		t.Errorf("unknown: got %v", err)
	}
}

func TestCreateInvalidatesOlderTokensOfTheSamePurposeOnly(t *testing.T) {
	repo, _, userID := newRepo(t)
	ctx := context.Background()

	repo.Create(ctx, token(userID, "reset-1", models.UserTokenPurposeResetPassword, time.Hour))
	repo.Create(ctx, token(userID, "verify-1", models.UserTokenPurposeVerifyEmail, time.Hour))
	repo.Create(ctx, token(userID, "reset-2", models.UserTokenPurposeResetPassword, time.Hour))

	if _, err := repo.Consume(ctx, "reset-1", models.UserTokenPurposeResetPassword); !errors.Is(err, models.ErrUserTokenInvalid) {
		t.Errorf("the older reset token must be invalid: %v", err)
	}
	if _, err := repo.Consume(ctx, "reset-2", models.UserTokenPurposeResetPassword); err != nil {
		t.Errorf("the newest reset token works: %v", err)
	}
	if _, err := repo.Consume(ctx, "verify-1", models.UserTokenPurposeVerifyEmail); err != nil {
		t.Errorf("another purpose is untouched: %v", err)
	}
}
