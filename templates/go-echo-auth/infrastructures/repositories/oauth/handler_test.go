package oauth_test

import (
	"context"
	"errors"
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/infrastructures/databases"
	"go-serviceboilerplate/infrastructures/databases/postgres/testdb"
	repositoryOAuth "go-serviceboilerplate/infrastructures/repositories/oauth"
	"sync"
	"testing"
	"time"

	"gorm.io/gorm"
)

const grace = 30 * time.Second

func newRepo(t *testing.T) (*repositoryOAuth.OAuthRepositories, *gorm.DB, string) {
	t.Helper()

	db := testdb.Open(t)
	user := models.User{Email: "u@example.com", PasswordHash: "h", FullName: "U"}
	if err := db.Create(&user).Error; err != nil {
		t.Fatal(err)
	}

	return repositoryOAuth.NewOAuthRepositories(&databases.DatabaseInstance{MainDB: db}), db, user.ID
}

func newSession(t *testing.T, repo *repositoryOAuth.OAuthRepositories, userID, hash string) *models.OAuthSession {
	t.Helper()

	session := &models.OAuthSession{UserID: userID, ClientID: "web", RefreshTokenHash: hash, ExpiresAt: time.Now().Add(time.Hour)}
	if err := repo.CreateSession(context.Background(), session); err != nil {
		t.Fatal(err)
	}

	return session
}

func TestConsumeCodeSingleUse(t *testing.T) {
	repo, _, userID := newRepo(t)
	ctx := context.Background()

	err := repo.CreateCode(ctx, &models.OAuthAuthorizationCode{CodeHash: "c1", ClientID: "web", UserID: userID, CodeChallenge: "ch", Scope: "s", ExpiresAt: time.Now().Add(time.Minute)})
	if err != nil {
		t.Fatal(err)
	}

	code, err := repo.ConsumeCode(ctx, "c1")
	if err != nil || code.ClientID != "web" || code.CodeChallenge != "ch" || code.UserID != userID || code.Scope != "s" {
		t.Fatalf("first use: %+v, %v", code, err)
	}
	if _, err := repo.ConsumeCode(ctx, "c1"); !errors.Is(err, models.ErrAuthorizationCodeInvalid) {
		t.Errorf("second use: got %v", err)
	}
}

func TestConsumeCodeConcurrentOnlyOneWins(t *testing.T) {
	repo, _, userID := newRepo(t)
	ctx := context.Background()
	repo.CreateCode(ctx, &models.OAuthAuthorizationCode{CodeHash: "race", ClientID: "web", UserID: userID, CodeChallenge: "ch", ExpiresAt: time.Now().Add(time.Minute)})

	const workers = 10
	var wg sync.WaitGroup
	var mu sync.Mutex
	successes := 0
	for range workers {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if _, err := repo.ConsumeCode(ctx, "race"); err == nil {
				mu.Lock()
				successes++
				mu.Unlock()
			}
		}()
	}
	wg.Wait()

	if successes != 1 {
		t.Errorf("%d goroutines consumed the code, want exactly 1", successes)
	}
}

func TestConsumeCodeExpiredAndUnknown(t *testing.T) {
	repo, _, userID := newRepo(t)
	ctx := context.Background()
	repo.CreateCode(ctx, &models.OAuthAuthorizationCode{CodeHash: "old", ClientID: "web", UserID: userID, CodeChallenge: "ch", ExpiresAt: time.Now().Add(-time.Hour)})

	for _, hash := range []string{"old", "missing"} {
		if _, err := repo.ConsumeCode(ctx, hash); !errors.Is(err, models.ErrAuthorizationCodeInvalid) {
			t.Errorf("%s: got %v", hash, err)
		}
	}
}

func TestGetSessionByCurrentAndPreviousHash(t *testing.T) {
	repo, _, userID := newRepo(t)
	ctx := context.Background()
	session := newSession(t, repo, userID, "r1")

	if err := repo.RotateSession(ctx, session.ID, "r1", "r2", time.Now().Add(2*time.Hour), grace); err != nil {
		t.Fatal(err)
	}

	for _, hash := range []string{"r1", "r2"} {
		got, err := repo.GetSessionByRefreshHash(ctx, hash)
		if err != nil || got.ID != session.ID {
			t.Errorf("%s: %+v, %v", hash, got, err)
		}
	}
	if _, err := repo.GetSessionByRefreshHash(ctx, "nope"); !errors.Is(err, models.ErrSessionNotFound) {
		t.Errorf("got %v, want ErrSessionNotFound", err)
	}
}

func TestRotateSessionMovesHashToPrevious(t *testing.T) {
	repo, db, userID := newRepo(t)
	ctx := context.Background()
	session := newSession(t, repo, userID, "r1")
	newExpiry := time.Now().Add(5 * time.Hour).Truncate(time.Second)

	if err := repo.RotateSession(ctx, session.ID, "r1", "r2", newExpiry, grace); err != nil {
		t.Fatal(err)
	}

	var got models.OAuthSession
	db.First(&got, "id = ?", session.ID)
	if got.RefreshTokenHash != "r2" || got.PreviousRefreshTokenHash == nil || *got.PreviousRefreshTokenHash != "r1" {
		t.Errorf("hashes not rotated: %+v", got)
	}
	if got.RotatedAt == nil || !got.ExpiresAt.Equal(newExpiry) {
		t.Errorf("rotated_at or expires_at not set: %+v", got)
	}
}

func TestRotateSessionAcceptsPreviousHashInsideGraceOnly(t *testing.T) {
	repo, db, userID := newRepo(t)
	ctx := context.Background()
	session := newSession(t, repo, userID, "r1")
	expiry := time.Now().Add(time.Hour)

	repo.RotateSession(ctx, session.ID, "r1", "r2", expiry, grace)

	if err := repo.RotateSession(ctx, session.ID, "r1", "r3", expiry, grace); err != nil {
		t.Errorf("a concurrent refresh with the previous token inside the grace window must work: %v", err)
	}

	db.Model(&models.OAuthSession{}).Where("id = ?", session.ID).Update("rotated_at", time.Now().Add(-time.Minute))
	if err := repo.RotateSession(ctx, session.ID, "r2", "r4", expiry, grace); !errors.Is(err, models.ErrSessionRotationRejected) {
		t.Errorf("the previous token after the grace window: got %v, want ErrSessionRotationRejected", err)
	}
}

func TestRotateSessionRejectsWrongRevokedAndExpired(t *testing.T) {
	repo, db, userID := newRepo(t)
	ctx := context.Background()
	expiry := time.Now().Add(time.Hour)

	wrong := newSession(t, repo, userID, "w1")
	if err := repo.RotateSession(ctx, wrong.ID, "other", "w2", expiry, grace); !errors.Is(err, models.ErrSessionRotationRejected) {
		t.Errorf("wrong hash: got %v", err)
	}

	revoked := newSession(t, repo, userID, "v1")
	repo.RevokeSession(ctx, revoked.ID)
	if err := repo.RotateSession(ctx, revoked.ID, "v1", "v2", expiry, grace); !errors.Is(err, models.ErrSessionRotationRejected) {
		t.Errorf("revoked: got %v", err)
	}

	expired := newSession(t, repo, userID, "e1")
	db.Model(&models.OAuthSession{}).Where("id = ?", expired.ID).Update("expires_at", time.Now().Add(-time.Hour))
	if err := repo.RotateSession(ctx, expired.ID, "e1", "e2", expiry, grace); !errors.Is(err, models.ErrSessionRotationRejected) {
		t.Errorf("expired: got %v", err)
	}
}

func TestRotateSessionConcurrentWithSameTokenBothSucceed(t *testing.T) {
	repo, _, userID := newRepo(t)
	ctx := context.Background()
	session := newSession(t, repo, userID, "r1")

	var wg sync.WaitGroup
	errs := make([]error, 2)
	for i, newHash := range []string{"a", "b"} {
		wg.Add(1)
		go func() {
			defer wg.Done()
			errs[i] = repo.RotateSession(ctx, session.ID, "r1", newHash, time.Now().Add(time.Hour), grace)
		}()
	}
	wg.Wait()

	if errs[0] != nil || errs[1] != nil {
		t.Errorf("both refreshes with the same token must succeed inside the grace window: %v, %v", errs[0], errs[1])
	}
}

func TestRevokeSession(t *testing.T) {
	repo, db, userID := newRepo(t)
	ctx := context.Background()
	session := newSession(t, repo, userID, "r1")

	if err := repo.RevokeSession(ctx, session.ID); err != nil {
		t.Fatal(err)
	}
	if err := repo.RevokeSession(ctx, session.ID); err != nil {
		t.Errorf("revoking twice is not an error: %v", err)
	}

	var got models.OAuthSession
	db.First(&got, "id = ?", session.ID)
	if got.RevokedAt == nil {
		t.Error("revoked_at must be set")
	}
}

func TestRevokeUserSessionsSparesTheExceptedOne(t *testing.T) {
	repo, db, userID := newRepo(t)
	ctx := context.Background()
	keep := newSession(t, repo, userID, "k1")
	a := newSession(t, repo, userID, "a1")
	b := newSession(t, repo, userID, "b1")

	other := models.User{Email: "other@example.com", PasswordHash: "h", FullName: "O"}
	db.Create(&other)
	otherSession := newSession(t, repo, other.ID, "o1")

	n, err := repo.RevokeUserSessions(ctx, userID, keep.ID)
	if err != nil || n != 2 {
		t.Fatalf("revoked %d, %v, want 2", n, err)
	}

	revoked := func(id string) bool {
		var s models.OAuthSession
		db.First(&s, "id = ?", id)
		return s.RevokedAt != nil
	}
	if revoked(keep.ID) || !revoked(a.ID) || !revoked(b.ID) || revoked(otherSession.ID) {
		t.Error("only the user's other sessions may be revoked")
	}

	n, err = repo.RevokeUserSessions(ctx, userID, "")
	if err != nil || n != 1 || !revoked(keep.ID) {
		t.Errorf("without an exception every active session goes: %d, %v", n, err)
	}
}
