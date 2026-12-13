package oauth_test

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/infrastructures/configurations"
	"go-serviceboilerplate/infrastructures/databases"
	"go-serviceboilerplate/infrastructures/databases/postgres/testdb"
	"go-serviceboilerplate/infrastructures/oauth_clients"
	repositoryOAuth "go-serviceboilerplate/infrastructures/repositories/oauth"
	repositoryRolePermissions "go-serviceboilerplate/infrastructures/repositories/role_permissions"
	repositoryUsers "go-serviceboilerplate/infrastructures/repositories/users"
	"go-serviceboilerplate/infrastructures/security"
	"io"
	"os"
	"strings"
	"testing"
	"time"

	usecaseOAuth "go-serviceboilerplate/applications/usecases/oauth"

	"go-serviceboilerplate/commons/constants"

	"gorm.io/gorm"
)

const (
	password      = "correct horse"
	billingSecret = "billing-secret-0123456789abcdef0123456789"
	verifier      = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
	clientsJSON   = `[
		{"client_id": "web", "name": "Web"},
		{"client_id": "admin", "name": "Admin", "required_permission": "admin_dashboard_access"},
		{"client_id": "billing-service", "type": "confidential", "client_secret_env": "BILLING_SERVICE_SECRET", "allowed_scopes": ["users:read", "users:write"]}
	]`
)

var meta = models.OAuthClientMeta{IP: "203.0.113.7", UserAgent: "test-agent"}

type fixture struct {
	uc           *usecaseOAuth.OAuthUsecase
	db           *gorm.DB
	users        *repositoryUsers.UsersRepositories
	oauth        *repositoryOAuth.OAuthRepositories
	tokenManager *security.TokenManagerSecurity
	passwordHash *security.PasswordHashSecurity
	logs         func() string
}

func newFixture(t *testing.T) *fixture {
	t.Helper()
	t.Setenv("BILLING_SERVICE_SECRET", billingSecret)

	db := testdb.Open(t)
	testdb.Seed(t, db)

	reader, writer, _ := os.Pipe()
	original := os.Stdout
	os.Stdout = writer
	logger := configurations.NewSlogLogger()
	os.Stdout = original
	var buffer bytes.Buffer
	done := make(chan struct{})
	go func() {
		io.Copy(&buffer, reader)
		close(done)
	}()

	configs := &configurations.Configs{
		Envs: &models.ENVConfig{Auth: models.AuthConfig{
			JWTSecret: "0123456789abcdef0123456789abcdef", Issuer: "iss", Audience: "aud", AccessTokenTTL: 10 * time.Minute, BcryptCost: 10,
		}},
		Logger: logger,
	}
	registry, err := oauth_clients.ParseRegistry([]byte(clientsJSON), constants.PERMISSION_CATALOG)
	if err != nil {
		t.Fatal(err)
	}

	dbInstances := &databases.DatabaseInstance{MainDB: db}
	f := &fixture{
		db:           db,
		users:        repositoryUsers.NewUsersRepositories(dbInstances),
		oauth:        repositoryOAuth.NewOAuthRepositories(dbInstances),
		tokenManager: security.NewTokenManagerSecurity(configs),
		passwordHash: security.NewPasswordHashSecurity(configs),
		logs: func() string {
			writer.Close()
			<-done
			return buffer.String()
		},
	}
	f.uc = usecaseOAuth.NewOAuthUsecase(configs, registry, f.users, repositoryRolePermissions.NewRolePermissionsRepositories(dbInstances), f.oauth, f.tokenManager, f.passwordHash)

	return f
}

func (f *fixture) createUser(t *testing.T, email string, roleKeys ...string) *models.User {
	t.Helper()

	hash, err := f.passwordHash.Hash(password)
	if err != nil {
		t.Fatal(err)
	}
	now := time.Now()
	user := &models.User{Email: email, PasswordHash: hash, FullName: "Test", EmailVerifiedAt: &now}
	if err := f.users.Create(context.Background(), user, roleKeys...); err != nil {
		t.Fatal(err)
	}

	return user
}

func challengeOf(verifier string) string {
	sum := sha256.Sum256([]byte(verifier))
	return base64.RawURLEncoding.EncodeToString(sum[:])
}

func authorizeRequest(clientID, email string) models.OAuthAuthorizeRequest {
	return models.OAuthAuthorizeRequest{
		ClientID: clientID, Email: email, Password: password,
		CodeChallenge: challengeOf(verifier), CodeChallengeMethod: "S256",
	}
}

func (f *fixture) login(t *testing.T, clientID, email string) *models.TokenResponse {
	t.Helper()
	ctx := context.Background()

	code, err := f.uc.Authorize(ctx, authorizeRequest(clientID, email), meta)
	if err != nil {
		t.Fatalf("authorize: %v", err)
	}
	tokens, err := f.uc.Token(ctx, models.OAuthTokenRequest{GrantType: "authorization_code", Code: code.AuthorizationCode, CodeVerifier: verifier, ClientID: clientID}, meta)
	if err != nil {
		t.Fatalf("token: %v", err)
	}

	return tokens
}

func refreshRequest(clientID, refreshToken string) models.OAuthTokenRequest {
	return models.OAuthTokenRequest{GrantType: "refresh_token", RefreshToken: refreshToken, ClientID: clientID}
}

func oauthErr(t *testing.T, err error) *models.OAuthError {
	t.Helper()

	var oauthError *models.OAuthError
	if !errors.As(err, &oauthError) {
		t.Fatalf("expected an *OAuthError, got %v", err)
	}

	return oauthError
}

func expectError(t *testing.T, err error, code string, status int) {
	t.Helper()

	got := oauthErr(t, err)
	if got.Code != code || got.Status != status {
		t.Errorf("got %s (%d) %q, want %s (%d)", got.Code, got.Status, got.Description, code, status)
	}
}

func TestAuthorizationCodeHappyPath(t *testing.T) {
	f := newFixture(t)
	user := f.createUser(t, "jane@example.com")

	tokens := f.login(t, "web", "Jane@Example.com")

	claims, err := f.tokenManager.VerifyAccessToken(tokens.AccessToken)
	if err != nil {
		t.Fatalf("the access token must verify: %v", err)
	}
	if claims.Subject != user.ID || claims.ClientID != "web" || claims.SessionID == "" || claims.EmailVerified == nil || !*claims.EmailVerified {
		t.Errorf("unexpected claims: %+v", claims)
	}
	if tokens.TokenType != "Bearer" || tokens.ExpiresIn != 600 || tokens.RefreshToken == "" {
		t.Errorf("unexpected response: %+v", tokens)
	}

	session, err := f.oauth.GetSessionByRefreshHash(context.Background(), security.HashToken(tokens.RefreshToken))
	if err != nil || session.ID != claims.SessionID || session.UserID != user.ID || session.IP != meta.IP || session.UserAgent != meta.UserAgent {
		t.Errorf("session: %+v, %v", session, err)
	}
	if remaining := time.Until(session.ExpiresAt); remaining < 6*24*time.Hour || remaining > 8*24*time.Hour {
		t.Errorf("the default 7 day refresh TTL must apply, got %v", remaining)
	}
}

func TestAuthorizeValidation(t *testing.T) {
	f := newFixture(t)
	f.createUser(t, "jane@example.com")
	ctx := context.Background()

	mutate := func(change func(*models.OAuthAuthorizeRequest)) models.OAuthAuthorizeRequest {
		req := authorizeRequest("web", "jane@example.com")
		change(&req)
		return req
	}

	tests := []struct {
		name   string
		req    models.OAuthAuthorizeRequest
		code   string
		status int
	}{
		{"missing email", mutate(func(r *models.OAuthAuthorizeRequest) { r.Email = "" }), "invalid_request", 400},
		{"missing challenge", mutate(func(r *models.OAuthAuthorizeRequest) { r.CodeChallenge = "" }), "invalid_request", 400},
		{"plain method", mutate(func(r *models.OAuthAuthorizeRequest) { r.CodeChallengeMethod = "plain" }), "invalid_request", 400},
		{"malformed challenge", mutate(func(r *models.OAuthAuthorizeRequest) { r.CodeChallenge = "too-short" }), "invalid_request", 400},
		{"unknown client", mutate(func(r *models.OAuthAuthorizeRequest) { r.ClientID = "nope" }), "invalid_client", 400},
		{"service client", mutate(func(r *models.OAuthAuthorizeRequest) { r.ClientID = "billing-service" }), "invalid_client", 400},
		{"scope on a public client", mutate(func(r *models.OAuthAuthorizeRequest) { r.Scope = "users:read" }), "invalid_scope", 400},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := f.uc.Authorize(ctx, tt.req, meta)
			expectError(t, err, tt.code, tt.status)
		})
	}
}

func TestWrongPasswordUnknownEmailAndSuspendedLookIdentical(t *testing.T) {
	f := newFixture(t)
	f.createUser(t, "jane@example.com")
	suspended := f.createUser(t, "suspended@example.com")
	f.users.Update(context.Background(), suspended.ID, map[string]any{"suspended_at": time.Now()})
	ctx := context.Background()

	wrongPassword := authorizeRequest("web", "jane@example.com")
	wrongPassword.Password = "not the password"
	unknown := authorizeRequest("web", "nobody@example.com")
	suspendedReq := authorizeRequest("web", "suspended@example.com")

	var results []*models.OAuthError
	for _, req := range []models.OAuthAuthorizeRequest{wrongPassword, unknown, suspendedReq} {
		_, err := f.uc.Authorize(ctx, req, meta)
		results = append(results, oauthErr(t, err))
	}

	for _, got := range results {
		if *got != *results[0] {
			t.Errorf("responses differ: %+v vs %+v", got, results[0])
		}
	}
	if results[0].Code != "access_denied" || results[0].Status != 400 {
		t.Errorf("want a generic access_denied, got %+v", results[0])
	}
}

func TestTokenExchangeFailures(t *testing.T) {
	ctx := context.Background()

	t.Run("wrong verifier burns the code", func(t *testing.T) {
		f := newFixture(t)
		f.createUser(t, "jane@example.com")
		code, _ := f.uc.Authorize(ctx, authorizeRequest("web", "jane@example.com"), meta)

		_, err := f.uc.Token(ctx, models.OAuthTokenRequest{GrantType: "authorization_code", Code: code.AuthorizationCode, CodeVerifier: strings.Repeat("a", 43), ClientID: "web"}, meta)
		expectError(t, err, "invalid_grant", 400)

		_, err = f.uc.Token(ctx, models.OAuthTokenRequest{GrantType: "authorization_code", Code: code.AuthorizationCode, CodeVerifier: verifier, ClientID: "web"}, meta)
		expectError(t, err, "invalid_grant", 400)
	})

	t.Run("code used by another client", func(t *testing.T) {
		f := newFixture(t)
		f.createUser(t, "jane@example.com", "editor")
		code, _ := f.uc.Authorize(ctx, authorizeRequest("web", "jane@example.com"), meta)

		_, err := f.uc.Token(ctx, models.OAuthTokenRequest{GrantType: "authorization_code", Code: code.AuthorizationCode, CodeVerifier: verifier, ClientID: "admin"}, meta)

		expectError(t, err, "invalid_grant", 400)
		if !strings.Contains(f.logs(), "another client") {
			t.Error("the mismatch must be logged")
		}
	})

	t.Run("code reuse fails and is logged", func(t *testing.T) {
		f := newFixture(t)
		f.createUser(t, "jane@example.com")
		code, _ := f.uc.Authorize(ctx, authorizeRequest("web", "jane@example.com"), meta)
		req := models.OAuthTokenRequest{GrantType: "authorization_code", Code: code.AuthorizationCode, CodeVerifier: verifier, ClientID: "web"}

		if _, err := f.uc.Token(ctx, req, meta); err != nil {
			t.Fatal(err)
		}
		_, err := f.uc.Token(ctx, req, meta)

		expectError(t, err, "invalid_grant", 400)
		if !strings.Contains(f.logs(), "already used") {
			t.Error("the reuse must be logged")
		}
	})

	t.Run("unknown code", func(t *testing.T) {
		f := newFixture(t)
		_, err := f.uc.Token(ctx, models.OAuthTokenRequest{GrantType: "authorization_code", Code: "nope", CodeVerifier: verifier, ClientID: "web"}, meta)
		expectError(t, err, "invalid_grant", 400)
	})

	t.Run("missing parameters", func(t *testing.T) {
		f := newFixture(t)
		_, err := f.uc.Token(ctx, models.OAuthTokenRequest{GrantType: "authorization_code", ClientID: "web"}, meta)
		expectError(t, err, "invalid_request", 400)
	})

	t.Run("user suspended between authorize and token", func(t *testing.T) {
		f := newFixture(t)
		user := f.createUser(t, "jane@example.com")
		code, _ := f.uc.Authorize(ctx, authorizeRequest("web", "jane@example.com"), meta)
		f.users.Update(ctx, user.ID, map[string]any{"suspended_at": time.Now()})

		_, err := f.uc.Token(ctx, models.OAuthTokenRequest{GrantType: "authorization_code", Code: code.AuthorizationCode, CodeVerifier: verifier, ClientID: "web"}, meta)
		expectError(t, err, "access_denied", 400)
	})
}

func TestUnsupportedAndMissingGrantType(t *testing.T) {
	f := newFixture(t)

	_, err := f.uc.Token(context.Background(), models.OAuthTokenRequest{GrantType: "password"}, meta)
	expectError(t, err, "unsupported_grant_type", 400)

	_, err = f.uc.Token(context.Background(), models.OAuthTokenRequest{}, meta)
	expectError(t, err, "invalid_request", 400)
}

func TestAdminClientNeedsTheRequiredPermission(t *testing.T) {
	f := newFixture(t)
	f.createUser(t, "member@example.com")
	f.createUser(t, "editor@example.com", "editor")
	ctx := context.Background()

	_, err := f.uc.Authorize(ctx, authorizeRequest("admin", "member@example.com"), meta)
	expectError(t, err, "access_denied", 400)

	f.login(t, "admin", "editor@example.com")
}

func TestSuperadminLoginIsLoggedAtWarn(t *testing.T) {
	f := newFixture(t)
	hash, _ := f.passwordHash.Hash(password)
	root := &models.User{Email: "root@example.com", PasswordHash: hash, FullName: "Root", IsSystem: true}
	if err := f.users.Create(context.Background(), root, "superadmin"); err != nil {
		t.Fatal(err)
	}
	f.createUser(t, "jane@example.com")

	f.login(t, "admin", "root@example.com")
	f.login(t, "web", "jane@example.com")

	logs := f.logs()
	if strings.Count(logs, "break-glass superadmin login") != 1 {
		t.Fatalf("exactly one break-glass login must be logged: %s", logs)
	}
	for _, line := range strings.Split(logs, "\n") {
		if strings.Contains(line, "break-glass") && (!strings.Contains(line, `"level":"WARN"`) || !strings.Contains(line, `"client_id":"admin"`) || !strings.Contains(line, meta.IP)) {
			t.Errorf("the line must be WARN with client and IP: %s", line)
		}
	}
	if strings.Contains(logs, password) {
		t.Error("passwords must never be logged")
	}
}

func TestRefreshRotatesAndKeepsThePreviousTokenInsideGrace(t *testing.T) {
	f := newFixture(t)
	f.createUser(t, "jane@example.com")
	ctx := context.Background()
	first := f.login(t, "web", "jane@example.com")

	second, err := f.uc.Token(ctx, refreshRequest("web", first.RefreshToken), meta)
	if err != nil {
		t.Fatal(err)
	}
	if second.RefreshToken == first.RefreshToken || second.AccessToken == "" {
		t.Error("a new refresh token and access token are expected")
	}

	third, err := f.uc.Token(ctx, refreshRequest("web", first.RefreshToken), meta)
	if err != nil {
		t.Fatalf("the previous token must work inside the grace window: %v", err)
	}
	if _, err := f.uc.Token(ctx, refreshRequest("web", third.RefreshToken), meta); err != nil {
		t.Errorf("the newest token works: %v", err)
	}
}

func TestRefreshReuseAfterGraceRevokesTheSession(t *testing.T) {
	f := newFixture(t)
	f.createUser(t, "jane@example.com")
	ctx := context.Background()
	first := f.login(t, "web", "jane@example.com")
	second, _ := f.uc.Token(ctx, refreshRequest("web", first.RefreshToken), meta)
	f.db.Model(&models.OAuthSession{}).Where("1 = 1").Update("rotated_at", time.Now().Add(-time.Minute))

	_, err := f.uc.Token(ctx, refreshRequest("web", first.RefreshToken), meta)
	expectError(t, err, "invalid_grant", 400)

	_, err = f.uc.Token(ctx, refreshRequest("web", second.RefreshToken), meta)
	expectError(t, err, "invalid_grant", 400)
	if !strings.Contains(f.logs(), "reuse detected") {
		t.Error("the reuse must be logged")
	}
}

func TestRefreshRefusals(t *testing.T) {
	ctx := context.Background()

	t.Run("unknown token", func(t *testing.T) {
		f := newFixture(t)
		_, err := f.uc.Token(ctx, refreshRequest("web", "nope"), meta)
		expectError(t, err, "invalid_grant", 400)
	})

	t.Run("another client", func(t *testing.T) {
		f := newFixture(t)
		f.createUser(t, "editor@example.com", "editor")
		tokens := f.login(t, "web", "editor@example.com")

		_, err := f.uc.Token(ctx, refreshRequest("admin", tokens.RefreshToken), meta)
		expectError(t, err, "invalid_grant", 400)
		if _, err := f.uc.Token(ctx, refreshRequest("web", tokens.RefreshToken), meta); err != nil {
			t.Errorf("a wrong-client attempt must not revoke the session: %v", err)
		}
	})

	t.Run("suspended user", func(t *testing.T) {
		f := newFixture(t)
		user := f.createUser(t, "jane@example.com")
		tokens := f.login(t, "web", "jane@example.com")
		f.users.Update(ctx, user.ID, map[string]any{"suspended_at": time.Now()})

		_, err := f.uc.Token(ctx, refreshRequest("web", tokens.RefreshToken), meta)
		expectError(t, err, "access_denied", 400)
	})

	t.Run("revoked session", func(t *testing.T) {
		f := newFixture(t)
		user := f.createUser(t, "jane@example.com")
		tokens := f.login(t, "web", "jane@example.com")
		f.oauth.RevokeUserSessions(ctx, user.ID, "")

		_, err := f.uc.Token(ctx, refreshRequest("web", tokens.RefreshToken), meta)
		expectError(t, err, "invalid_grant", 400)
	})

	t.Run("expired session", func(t *testing.T) {
		f := newFixture(t)
		f.createUser(t, "jane@example.com")
		tokens := f.login(t, "web", "jane@example.com")
		f.db.Model(&models.OAuthSession{}).Where("1 = 1").Update("expires_at", time.Now().Add(-time.Second))

		_, err := f.uc.Token(ctx, refreshRequest("web", tokens.RefreshToken), meta)
		expectError(t, err, "invalid_grant", 400)
	})

	t.Run("required permission is checked again", func(t *testing.T) {
		f := newFixture(t)
		user := f.createUser(t, "editor@example.com", "editor")
		tokens := f.login(t, "admin", "editor@example.com")
		f.db.Exec(`DELETE FROM user_roles WHERE user_id = ?`, user.ID)

		_, err := f.uc.Token(ctx, refreshRequest("admin", tokens.RefreshToken), meta)
		expectError(t, err, "access_denied", 400)
	})

	t.Run("expiry is extended on rotation", func(t *testing.T) {
		f := newFixture(t)
		f.createUser(t, "jane@example.com")
		tokens := f.login(t, "web", "jane@example.com")
		f.db.Model(&models.OAuthSession{}).Where("1 = 1").Update("expires_at", time.Now().Add(time.Hour))

		if _, err := f.uc.Token(ctx, refreshRequest("web", tokens.RefreshToken), meta); err != nil {
			t.Fatal(err)
		}

		var session models.OAuthSession
		f.db.First(&session)
		if time.Until(session.ExpiresAt) < 6*24*time.Hour {
			t.Errorf("rotation must extend the expiry, got %v", time.Until(session.ExpiresAt))
		}
	})
}

func basicRequest(clientID, secret, scope string) models.OAuthTokenRequest {
	return models.OAuthTokenRequest{GrantType: "client_credentials", Scope: scope, HasBasicAuth: true, BasicClientID: clientID, BasicClientSecret: secret}
}

func TestClientCredentials(t *testing.T) {
	f := newFixture(t)

	t.Run("issues a service token without a refresh token", func(t *testing.T) {
		tokens, err := f.uc.Token(context.Background(), basicRequest("billing-service", billingSecret, "users:read"), meta)
		if err != nil {
			t.Fatal(err)
		}

		claims, err := f.tokenManager.VerifyAccessToken(tokens.AccessToken)
		if err != nil || !claims.IsService() || claims.Subject != "billing-service" || claims.Scope != "users:read" {
			t.Errorf("claims = %+v, %v", claims, err)
		}
		if tokens.RefreshToken != "" || tokens.Scope != "users:read" {
			t.Errorf("unexpected response: %+v", tokens)
		}
	})

	t.Run("an empty scope means every allowed scope", func(t *testing.T) {
		tokens, err := f.uc.Token(context.Background(), basicRequest("billing-service", billingSecret, ""), meta)
		if err != nil || tokens.Scope != "users:read users:write" {
			t.Errorf("got %+v, %v", tokens, err)
		}
	})

	t.Run("scope outside allowed_scopes", func(t *testing.T) {
		_, err := f.uc.Token(context.Background(), basicRequest("billing-service", billingSecret, "users:read admin:all"), meta)
		expectError(t, err, "invalid_scope", 400)
	})

	t.Run("client authentication failures are 401 invalid_client", func(t *testing.T) {
		for name, req := range map[string]models.OAuthTokenRequest{
			"wrong secret":   basicRequest("billing-service", "wrong", ""),
			"empty secret":   basicRequest("billing-service", "", ""),
			"unknown client": basicRequest("nope", billingSecret, ""),
			"public client":  basicRequest("web", "", ""),
			"no basic auth":  {GrantType: "client_credentials"},
		} {
			_, err := f.uc.Token(context.Background(), req, meta)
			if got := oauthErr(t, err); got.Code != "invalid_client" || got.Status != 401 {
				t.Errorf("%s: got %+v", name, got)
			}
		}
	})
}

func TestRevoke(t *testing.T) {
	f := newFixture(t)
	f.createUser(t, "jane@example.com")
	ctx := context.Background()

	tokens := f.login(t, "web", "jane@example.com")
	f.uc.Revoke(ctx, models.OAuthRevokeRequest{Token: tokens.RefreshToken, ClientID: "admin"})
	if _, err := f.uc.Token(ctx, refreshRequest("web", tokens.RefreshToken), meta); err != nil {
		t.Errorf("another client must not be able to revoke the token: %v", err)
	}

	f.uc.Revoke(ctx, models.OAuthRevokeRequest{Token: "unknown", ClientID: "web"})
	f.uc.Revoke(ctx, models.OAuthRevokeRequest{})

	latest, _ := f.uc.Token(ctx, refreshRequest("web", tokens.RefreshToken), meta)
	f.uc.Revoke(ctx, models.OAuthRevokeRequest{Token: latest.RefreshToken, TokenTypeHint: "refresh_token", ClientID: "web"})
	_, err := f.uc.Token(ctx, refreshRequest("web", latest.RefreshToken), meta)
	expectError(t, err, "invalid_grant", 400)
}
