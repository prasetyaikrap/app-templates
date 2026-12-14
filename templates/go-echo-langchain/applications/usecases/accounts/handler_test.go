package accounts_test

import (
	"context"
	"errors"
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/commons/utils"
	"go-serviceboilerplate/infrastructures/security"
	"net/url"
	"slices"
	"strings"
	"testing"
	"time"
)

func tokenFromMail(t *testing.T, msg models.EmailMessage, wantPrefix string) string {
	t.Helper()

	start := strings.Index(msg.Text, wantPrefix)
	if start < 0 {
		t.Fatalf("no link starting with %s in %q", wantPrefix, msg.Text)
	}
	link := strings.Fields(msg.Text[start:])[0]
	parsed, err := url.Parse(link)
	if err != nil || parsed.Query().Get("token") == "" {
		t.Fatalf("link %q has no token: %v", link, err)
	}

	return parsed.Query().Get("token")
}

func TestRegisterCreatesMemberAndSendsVerificationMail(t *testing.T) {
	f := newFixture(t, true)
	ctx := context.Background()

	response, err := f.uc.Register(ctx, models.RegisterRequest{Email: "Jane@Example.com", Password: "correct horse", FullName: "Jane", ClientID: "web"})
	if err != nil {
		t.Fatal(err)
	}
	if response.Email != "jane@example.com" || response.EmailVerified {
		t.Errorf("unexpected response: %+v", response)
	}

	var roleKeys []string
	f.db.Raw(`SELECT r.key FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = ?`, response.ID).Scan(&roleKeys)
	if !slices.Equal(roleKeys, []string{"member"}) {
		t.Errorf("roles = %v, want [member]", roleKeys)
	}

	msg := f.mailer.waitForMail(t)
	if msg.To != "jane@example.com" || !strings.Contains(msg.Subject, "Web app") {
		t.Errorf("unexpected mail: %+v", msg)
	}
	token := tokenFromMail(t, msg, "https://app.example.com/verify-email")

	if err := f.uc.VerifyEmail(ctx, token); err != nil {
		t.Fatalf("verify: %v", err)
	}
	user, _ := f.users.GetByEmail(ctx, "jane@example.com")
	if user.EmailVerifiedAt == nil {
		t.Error("email must be verified")
	}
	if err := f.uc.VerifyEmail(ctx, token); statusOf(t, err) != 400 {
		t.Errorf("a used link must fail with 400, got %v", err)
	}
}

func TestRegisterWithMailerOffStillWorks(t *testing.T) {
	f := newFixture(t, false)

	if _, err := f.uc.Register(context.Background(), models.RegisterRequest{Email: "a@example.com", Password: "correct horse", FullName: "A", ClientID: "web"}); err != nil {
		t.Fatal(err)
	}
	f.mailer.assertNoMail(t)
}

func TestRegisterRefusals(t *testing.T) {
	f := newFixture(t, false)
	ctx := context.Background()
	f.createUser(t, "taken@example.com", "correct horse")

	tests := []struct {
		name string
		req  models.RegisterRequest
		want int
	}{
		{"duplicate email any case", models.RegisterRequest{Email: "TAKEN@example.com", Password: "correct horse", FullName: "X", ClientID: "web"}, 409},
		{"weak password", models.RegisterRequest{Email: "b@example.com", Password: "short", FullName: "X", ClientID: "web"}, 400},
		{"password over 72 bytes", models.RegisterRequest{Email: "c@example.com", Password: strings.Repeat("a", 73), FullName: "X", ClientID: "web"}, 400},
		{"unknown client", models.RegisterRequest{Email: "d@example.com", Password: "correct horse", FullName: "X", ClientID: "nope"}, 400},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := f.uc.Register(ctx, tt.req)
			if got := statusOf(t, err); got != tt.want {
				t.Errorf("status = %d, want %d", got, tt.want)
			}
		})
	}
}

func TestVerifyEmailRejectsWrongPurposeAndUnknownToken(t *testing.T) {
	f := newFixture(t, true)
	ctx := context.Background()
	user := f.createUser(t, "u@example.com", "correct horse")

	f.userTokens.Create(ctx, &models.UserToken{TokenHash: security.HashToken("reset-token"), UserID: user.ID, Purpose: models.UserTokenPurposeResetPassword, ExpiresAt: time.Now().Add(time.Hour)})

	for _, token := range []string{"reset-token", "unknown"} {
		if err := f.uc.VerifyEmail(ctx, token); statusOf(t, err) != 400 {
			t.Errorf("%s: got %v, want 400", token, err)
		}
	}
}

func TestResendVerification(t *testing.T) {
	ctx := context.Background()

	t.Run("mailer off is 503", func(t *testing.T) {
		f := newFixture(t, false)
		user := f.createUser(t, "u@example.com", "correct horse")

		if err := f.uc.ResendVerification(userCtx(user, "")); statusOf(t, err) != 503 {
			t.Errorf("got %v, want 503", err)
		}
	})

	t.Run("sends a fresh link", func(t *testing.T) {
		f := newFixture(t, true)
		user := f.createUser(t, "u@example.com", "correct horse")

		if err := f.uc.ResendVerification(userCtx(user, "sid")); err != nil {
			t.Fatal(err)
		}
		token := tokenFromMail(t, f.mailer.waitForMail(t), "https://app.example.com/verify-email")
		if err := f.uc.VerifyEmail(ctx, token); err != nil {
			t.Errorf("the resent link must work: %v", err)
		}
	})

	t.Run("already verified is 400", func(t *testing.T) {
		f := newFixture(t, true)
		user := f.createUser(t, "u@example.com", "correct horse")
		f.users.Update(ctx, user.ID, map[string]any{"email_verified_at": time.Now()})

		if err := f.uc.ResendVerification(userCtx(user, "sid")); statusOf(t, err) != 400 {
			t.Errorf("got %v, want 400", err)
		}
	})

	t.Run("service token is refused", func(t *testing.T) {
		f := newFixture(t, true)
		claims := &models.AccessTokenClaims{ClientID: "billing"}
		claims.Subject = "billing"

		if err := f.uc.ResendVerification(utils.WithAccessTokenClaims(ctx, claims)); statusOf(t, err) != 403 {
			t.Errorf("got %v, want 403", err)
		}
	})
}

func TestForgotPassword(t *testing.T) {
	ctx := context.Background()
	req := func(email string) models.ForgotPasswordRequest {
		return models.ForgotPasswordRequest{Email: email, ClientID: "web"}
	}

	t.Run("mailer off is 503 for any email", func(t *testing.T) {
		f := newFixture(t, false)
		if err := f.uc.ForgotPassword(ctx, req("anyone@example.com")); statusOf(t, err) != 503 {
			t.Errorf("got %v, want 503", err)
		}
	})

	t.Run("known email gets a link, unknown gets nothing but the same result", func(t *testing.T) {
		f := newFixture(t, true)
		f.createUser(t, "known@example.com", "correct horse")

		if err := f.uc.ForgotPassword(ctx, req("nobody@example.com")); err != nil {
			t.Errorf("unknown email must look like success: %v", err)
		}
		f.mailer.assertNoMail(t)

		if err := f.uc.ForgotPassword(ctx, req("KNOWN@example.com")); err != nil {
			t.Fatal(err)
		}
		msg := f.mailer.waitForMail(t)
		tokenFromMail(t, msg, "https://app.example.com/reset-password")
		if msg.To != "known@example.com" {
			t.Errorf("sent to %s", msg.To)
		}
	})

	t.Run("no mail to the env-managed account or a suspended user", func(t *testing.T) {
		f := newFixture(t, true)
		system := &models.User{Email: "root@example.com", PasswordHash: "x", FullName: "Root", IsSystem: true}
		f.users.Create(ctx, system, "superadmin")
		suspended := f.createUser(t, "suspended@example.com", "correct horse")
		f.users.Update(ctx, suspended.ID, map[string]any{"suspended_at": time.Now()})

		for _, email := range []string{"root@example.com", "suspended@example.com"} {
			if err := f.uc.ForgotPassword(ctx, req(email)); err != nil {
				t.Errorf("%s: must look like success: %v", email, err)
			}
		}
		f.mailer.assertNoMail(t)
	})

	t.Run("unknown client is 400", func(t *testing.T) {
		f := newFixture(t, true)
		if err := f.uc.ForgotPassword(ctx, models.ForgotPasswordRequest{Email: "a@example.com", ClientID: "nope"}); statusOf(t, err) != 400 {
			t.Errorf("got %v, want 400", err)
		}
	})
}

func TestResetPasswordRevokesSessionsAndIsSingleUse(t *testing.T) {
	f := newFixture(t, true)
	ctx := context.Background()
	user := f.createUser(t, "u@example.com", "old password")
	session := f.createSession(t, user.ID)

	f.uc.ForgotPassword(ctx, models.ForgotPasswordRequest{Email: "u@example.com", ClientID: "web"})
	token := tokenFromMail(t, f.mailer.waitForMail(t), "https://app.example.com/reset-password")

	if err := f.uc.ResetPassword(ctx, models.ResetPasswordRequest{Token: token, NewPassword: "short"}); statusOf(t, err) != 400 {
		t.Errorf("a weak password must be 400, got %v", err)
	}
	if err := f.uc.ResetPassword(ctx, models.ResetPasswordRequest{Token: token, NewPassword: "brand new password"}); err != nil {
		t.Fatal(err)
	}

	updated, _ := f.users.GetByID(ctx, user.ID)
	if f.passwordHash.Compare(updated.PasswordHash, "brand new password") != nil || f.passwordHash.Compare(updated.PasswordHash, "old password") == nil {
		t.Error("the password must be replaced")
	}
	if !f.isRevoked(t, session.ID) {
		t.Error("every session must be revoked")
	}
	if err := f.uc.ResetPassword(ctx, models.ResetPasswordRequest{Token: token, NewPassword: "another password"}); statusOf(t, err) != 400 {
		t.Errorf("a used token must fail with 400, got %v", err)
	}
}

func TestResetPasswordRefusesEnvManagedAccount(t *testing.T) {
	f := newFixture(t, true)
	ctx := context.Background()
	system := &models.User{Email: "root@example.com", PasswordHash: "original", FullName: "Root", IsSystem: true}
	f.users.Create(ctx, system, "superadmin")
	f.userTokens.Create(ctx, &models.UserToken{TokenHash: security.HashToken("tok"), UserID: system.ID, Purpose: models.UserTokenPurposeResetPassword, ExpiresAt: time.Now().Add(time.Hour)})

	err := f.uc.ResetPassword(ctx, models.ResetPasswordRequest{Token: "tok", NewPassword: "brand new password"})

	if statusOf(t, err) != 403 || !errors.Is(err, models.ErrManagedByEnvironment) {
		t.Errorf("got %v, want 403 managed by environment", err)
	}
	if after, _ := f.users.GetByID(ctx, system.ID); after.PasswordHash != "original" {
		t.Error("the password must not change")
	}
}

func TestChangePassword(t *testing.T) {
	ctx := context.Background()

	t.Run("keeps the current session and revokes the others", func(t *testing.T) {
		f := newFixture(t, true)
		user := f.createUser(t, "u@example.com", "old password")
		current := f.createSession(t, user.ID)
		other := f.createSession(t, user.ID)

		err := f.uc.ChangePassword(userCtx(user, current.ID), models.ChangePasswordRequest{CurrentPassword: "old password", NewPassword: "brand new password"})
		if err != nil {
			t.Fatal(err)
		}

		if f.isRevoked(t, current.ID) || !f.isRevoked(t, other.ID) {
			t.Error("the current session must stay, the other must be revoked")
		}
		updated, _ := f.users.GetByID(ctx, user.ID)
		if f.passwordHash.Compare(updated.PasswordHash, "brand new password") != nil {
			t.Error("the password must be replaced")
		}
	})

	t.Run("wrong current password is 400 and changes nothing", func(t *testing.T) {
		f := newFixture(t, true)
		user := f.createUser(t, "u@example.com", "old password")
		other := f.createSession(t, user.ID)

		err := f.uc.ChangePassword(userCtx(user, "sid"), models.ChangePasswordRequest{CurrentPassword: "not it", NewPassword: "brand new password"})

		if statusOf(t, err) != 400 || f.isRevoked(t, other.ID) {
			t.Errorf("got %v, session revoked=%v", err, f.isRevoked(t, other.ID))
		}
	})

	t.Run("weak new password is 400", func(t *testing.T) {
		f := newFixture(t, true)
		user := f.createUser(t, "u@example.com", "old password")

		err := f.uc.ChangePassword(userCtx(user, "sid"), models.ChangePasswordRequest{CurrentPassword: "old password", NewPassword: "short"})
		if statusOf(t, err) != 400 {
			t.Errorf("got %v, want 400", err)
		}
	})

	t.Run("env-managed account is refused", func(t *testing.T) {
		f := newFixture(t, true)
		hash, _ := f.passwordHash.Hash("root password")
		system := &models.User{Email: "root@example.com", PasswordHash: hash, FullName: "Root", IsSystem: true}
		f.users.Create(ctx, system, "superadmin")

		err := f.uc.ChangePassword(userCtx(system, "sid"), models.ChangePasswordRequest{CurrentPassword: "root password", NewPassword: "brand new password"})
		if statusOf(t, err) != 403 {
			t.Errorf("got %v, want 403", err)
		}
	})
}

func TestRevokeAllSessions(t *testing.T) {
	f := newFixture(t, true)
	user := f.createUser(t, "u@example.com", "old password")
	a := f.createSession(t, user.ID)
	b := f.createSession(t, user.ID)

	if err := f.uc.RevokeAllSessions(userCtx(user, a.ID)); err != nil {
		t.Fatal(err)
	}
	if !f.isRevoked(t, a.ID) || !f.isRevoked(t, b.ID) {
		t.Error("every session including the current one must be revoked")
	}
}

func TestGetMeAndFeatures(t *testing.T) {
	f := newFixture(t, true)
	user := f.createUser(t, "u@example.com", "old password")

	me, err := f.uc.GetMe(userCtx(user, "sid"))
	if err != nil {
		t.Fatal(err)
	}
	if me.Email != "u@example.com" || me.EmailVerified || len(me.Roles) != 1 || *me.Roles[0].Key != "member" || len(me.Access.Global) != 0 || len(me.Access.Scopes) != 0 || me.Roles[0].ScopeType != "global" || me.Roles[0].ScopeID != "" {
		t.Errorf("unexpected profile: %+v", me)
	}

	var editorID string
	f.db.Raw(`SELECT id FROM roles WHERE key = 'editor'`).Scan(&editorID)
	if err := f.db.Create(&models.UserRole{UserID: user.ID, RoleID: editorID}).Error; err != nil {
		t.Fatal(err)
	}
	me, _ = f.uc.GetMe(userCtx(user, "sid"))
	if !slices.Equal(me.Access.Global, []string{"admin_dashboard_access"}) || me.Access.Scopes == nil {
		t.Errorf("access = %+v", me.Access)
	}

	if features := f.uc.Features(context.Background()); !features.Registration || !features.EmailVerification || !features.PasswordReset {
		t.Errorf("mailer on: %+v", features)
	}
	off := newFixtureOnDB(t, f.db, models.SuperadminConfig{}, false)
	if features := off.uc.Features(context.Background()); !features.Registration || features.EmailVerification || features.PasswordReset {
		t.Errorf("mailer off: %+v", features)
	}
}
