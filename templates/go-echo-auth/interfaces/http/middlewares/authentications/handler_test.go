package authentications_test

import (
	"context"
	"errors"
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/commons/utils"
	"go-serviceboilerplate/infrastructures/configurations"
	"go-serviceboilerplate/infrastructures/security"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"

	"github.com/labstack/echo/v4"

	authMiddleware "go-serviceboilerplate/interfaces/http/middlewares/authentications"
)

type fakeLoader struct {
	calls  atomic.Int32
	access *models.UserAccess
	err    error
}

func (l *fakeLoader) GetUserAccess(context.Context, string) (*models.UserAccess, error) {
	l.calls.Add(1)
	return l.access, l.err
}

type fixture struct {
	handler *authMiddleware.AuthenticationsMiddleware
	tokens  *security.TokenManagerSecurity
	loader  *fakeLoader
}

func newFixture(t *testing.T) *fixture {
	t.Helper()

	configs := &configurations.Configs{
		Envs: &models.ENVConfig{Auth: models.AuthConfig{
			JWTSecret: "0123456789abcdef0123456789abcdef", Issuer: "iss", Audience: "aud", AccessTokenTTL: 10 * time.Minute, BcryptCost: 10,
		}},
		Logger: configurations.NewSlogLogger(),
	}
	tokens := security.NewTokenManagerSecurity(configs)
	loader := &fakeLoader{access: &models.UserAccess{Global: models.NewPermissionSet("a", "b"), Scopes: map[string]map[string]models.PermissionSet{"workspace": {"w1": models.NewPermissionSet("s")}}}}

	return &fixture{handler: authMiddleware.NewAuthenticationsMiddleware(tokens, loader), tokens: tokens, loader: loader}
}

func (f *fixture) userToken(t *testing.T, emailVerified bool) string {
	t.Helper()

	token, _, err := f.tokens.IssueUserAccessToken(models.UserTokenInput{UserID: "user-1", ClientID: "web", SessionID: "sid-1", EmailVerified: emailVerified})
	if err != nil {
		t.Fatal(err)
	}

	return token
}

func (f *fixture) serviceToken(t *testing.T, scopes ...string) string {
	t.Helper()

	token, _, err := f.tokens.IssueServiceAccessToken("billing", scopes)
	if err != nil {
		t.Fatal(err)
	}

	return token
}

type response struct {
	status int
	header http.Header
}

func call(t *testing.T, authorization string, middlewares ...echo.MiddlewareFunc) response {
	t.Helper()

	e := echo.New()
	e.HTTPErrorHandler = utils.HttpErrorHandler
	e.GET("/x", func(c echo.Context) error { return c.String(http.StatusOK, "ok") }, middlewares...)

	req := httptest.NewRequest(http.MethodGet, "/x", nil)
	if authorization != "" {
		req.Header.Set(echo.HeaderAuthorization, authorization)
	}
	rec := httptest.NewRecorder()
	e.ServeHTTP(rec, req)

	return response{status: rec.Code, header: rec.Header()}
}

func TestAuthenticate(t *testing.T) {
	f := newFixture(t)
	valid := f.userToken(t, true)

	tests := []struct {
		name          string
		authorization string
		wantStatus    int
		wantChallenge string
	}{
		{"valid token", "Bearer " + valid, 200, ""},
		{"lowercase scheme", "bearer " + valid, 200, ""},
		{"uppercase scheme", "BEARER " + valid, 200, ""},
		{"missing header has no error attribute", "", 401, "Bearer"},
		{"other scheme has no error attribute", "Basic dXNlcjpwYXNz", 401, "Bearer"},
		{"bearer without token", "Bearer ", 401, "Bearer"},
		{"garbage token", "Bearer not-a-jwt", 401, `Bearer error="invalid_token"`},
		{"token signed with another secret", "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6ImF0K2p3dCJ9.e30.c2ln", 401, `Bearer error="invalid_token"`},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := call(t, tt.authorization, f.handler.Authenticate)

			if got.status != tt.wantStatus {
				t.Errorf("status = %d, want %d", got.status, tt.wantStatus)
			}
			if challenge := got.header.Get("WWW-Authenticate"); challenge != tt.wantChallenge {
				t.Errorf("WWW-Authenticate = %q, want %q", challenge, tt.wantChallenge)
			}
		})
	}
}

func TestAuthenticatePutsClaimsInTheRequestContext(t *testing.T) {
	f := newFixture(t)
	e := echo.New()
	var gotSubject string
	e.GET("/x", func(c echo.Context) error {
		claims, ok := utils.AccessTokenClaimsFromContext(c.Request().Context())
		if ok {
			gotSubject = claims.Subject
		}
		return c.NoContent(http.StatusOK)
	}, f.handler.Authenticate)

	req := httptest.NewRequest(http.MethodGet, "/x", nil)
	req.Header.Set(echo.HeaderAuthorization, "Bearer "+f.userToken(t, true))
	e.ServeHTTP(httptest.NewRecorder(), req)

	if gotSubject != "user-1" {
		t.Errorf("claims subject = %q", gotSubject)
	}
}

func TestOptionalAuthenticationNeverRejects(t *testing.T) {
	f := newFixture(t)

	for _, authorization := range []string{"", "Bearer garbage", "Bearer " + f.userToken(t, true)} {
		if got := call(t, authorization, f.handler.OptionalAuthentication); got.status != 200 {
			t.Errorf("%q: status = %d, want 200", authorization, got.status)
		}
	}
}

func TestRequireUserRejectsServiceTokens(t *testing.T) {
	f := newFixture(t)

	if got := call(t, "Bearer "+f.userToken(t, true), f.handler.Authenticate, f.handler.RequireUser); got.status != 200 {
		t.Errorf("user token: status = %d", got.status)
	}
	if got := call(t, "Bearer "+f.serviceToken(t, "users:read"), f.handler.Authenticate, f.handler.RequireUser); got.status != 403 {
		t.Errorf("service token: status = %d, want 403", got.status)
	}
	if got := call(t, "", f.handler.RequireUser); got.status != 401 {
		t.Errorf("no authentication at all: status = %d, want 401", got.status)
	}
}

func TestRequireScope(t *testing.T) {
	f := newFixture(t)
	scope := f.handler.RequireScope("users:read")

	if got := call(t, "Bearer "+f.serviceToken(t, "users:read", "other"), f.handler.Authenticate, scope); got.status != 200 {
		t.Errorf("service token with the scope: status = %d", got.status)
	}

	got := call(t, "Bearer "+f.serviceToken(t, "other"), f.handler.Authenticate, scope)
	if got.status != 403 || got.header.Get("WWW-Authenticate") != `Bearer error="insufficient_scope", scope="users:read"` {
		t.Errorf("service token without the scope: %d %q", got.status, got.header.Get("WWW-Authenticate"))
	}

	got = call(t, "Bearer "+f.userToken(t, true), f.handler.Authenticate, scope)
	if got.status != 403 || got.header.Get("WWW-Authenticate") == "" {
		t.Errorf("a user token must never satisfy a service scope: %d", got.status)
	}
}

func TestRequireVerifiedEmail(t *testing.T) {
	f := newFixture(t)

	if got := call(t, "Bearer "+f.userToken(t, true), f.handler.Authenticate, f.handler.RequireVerifiedEmail); got.status != 200 {
		t.Errorf("verified: status = %d", got.status)
	}
	if got := call(t, "Bearer "+f.userToken(t, false), f.handler.Authenticate, f.handler.RequireVerifiedEmail); got.status != 403 {
		t.Errorf("unverified: status = %d, want 403", got.status)
	}
	if got := call(t, "Bearer "+f.serviceToken(t), f.handler.Authenticate, f.handler.RequireVerifiedEmail); got.status != 403 {
		t.Errorf("service token: status = %d, want 403", got.status)
	}
}

func TestRequirePermission(t *testing.T) {
	f := newFixture(t)
	auth := "Bearer " + f.userToken(t, true)

	tests := []struct {
		name       string
		middleware echo.MiddlewareFunc
		want       int
	}{
		{"holds the permission", f.handler.RequirePermission("a"), 200},
		{"holds every permission", f.handler.RequirePermission("a", "b"), 200},
		{"missing permission", f.handler.RequirePermission("z"), 403},
		{"missing one of several", f.handler.RequirePermission("a", "z"), 403},
		{"any of: one held", f.handler.RequireAnyPermission("z", "b"), 200},
		{"any of: none held", f.handler.RequireAnyPermission("y", "z"), 403},
		{"no permission required never grants", f.handler.RequirePermission(), 403},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := call(t, auth, f.handler.Authenticate, tt.middleware)

			if got.status != tt.want {
				t.Errorf("status = %d, want %d", got.status, tt.want)
			}
			if tt.want == 403 && got.header.Get("WWW-Authenticate") != `Bearer error="insufficient_scope"` {
				t.Errorf("WWW-Authenticate = %q", got.header.Get("WWW-Authenticate"))
			}
		})
	}
}

func TestRequirePermissionRejectsSuspendedAndServiceAndUnknownUsers(t *testing.T) {
	f := newFixture(t)
	auth := "Bearer " + f.userToken(t, true)

	f.loader.access = &models.UserAccess{Global: models.NewPermissionSet("a"), Suspended: true}
	if got := call(t, auth, f.handler.Authenticate, f.handler.RequirePermission("a")); got.status != 403 {
		t.Errorf("suspended: status = %d, want 403", got.status)
	}

	f.loader.access = &models.UserAccess{Global: models.NewPermissionSet("a")}
	f.loader.calls.Store(0)
	if got := call(t, "Bearer "+f.serviceToken(t, "a"), f.handler.Authenticate, f.handler.RequirePermission("a")); got.status != 403 {
		t.Errorf("service token: status = %d, want 403", got.status)
	}
	if f.loader.calls.Load() != 0 {
		t.Errorf("the loader must not be called for a service token, got %d calls", f.loader.calls.Load())
	}

	f.loader.err = models.ErrUserNotFound
	got := call(t, auth, f.handler.Authenticate, f.handler.RequirePermission("a"))
	if got.status != 401 || got.header.Get("WWW-Authenticate") != `Bearer error="invalid_token"` {
		t.Errorf("deleted user: %d %q", got.status, got.header.Get("WWW-Authenticate"))
	}

	f.loader.err = errors.New("database down")
	if got := call(t, auth, f.handler.Authenticate, f.handler.RequirePermission("a")); got.status != 500 {
		t.Errorf("loader failure: status = %d, want 500", got.status)
	}
}

func TestPermissionsAreLoadedOncePerRequest(t *testing.T) {
	f := newFixture(t)
	e := echo.New()
	e.HTTPErrorHandler = utils.HttpErrorHandler
	var seen *models.UserAccess
	e.GET("/x", func(c echo.Context) error {
		seen, _ = utils.UserAccessFromContext(c.Request().Context())
		return c.NoContent(http.StatusOK)
	}, f.handler.Authenticate, f.handler.RequirePermission("a"), f.handler.RequireAnyPermission("b", "z"), f.handler.RequirePermission("a", "b"))

	req := httptest.NewRequest(http.MethodGet, "/x", nil)
	req.Header.Set(echo.HeaderAuthorization, "Bearer "+f.userToken(t, true))
	rec := httptest.NewRecorder()
	e.ServeHTTP(rec, req)

	if rec.Code != 200 || f.loader.calls.Load() != 1 {
		t.Errorf("status %d, loader calls %d, want 200 and 1", rec.Code, f.loader.calls.Load())
	}
	if seen == nil || !seen.Global.Has("a") || !seen.Global.Has("b") {
		t.Errorf("the permission set must be available to the handler: %v", seen)
	}
}

func callPath(t *testing.T, path, authorization string, middlewares ...echo.MiddlewareFunc) response {
	t.Helper()

	e := echo.New()
	e.HTTPErrorHandler = utils.HttpErrorHandler
	e.GET("/workspaces/:workspace_id", func(c echo.Context) error { return c.String(http.StatusOK, "ok") }, middlewares...)

	req := httptest.NewRequest(http.MethodGet, path, nil)
	req.Header.Set(echo.HeaderAuthorization, authorization)
	rec := httptest.NewRecorder()
	e.ServeHTTP(rec, req)

	return response{status: rec.Code, header: rec.Header()}
}

func TestRequireScopedPermission(t *testing.T) {
	f := newFixture(t)
	auth := "Bearer " + f.userToken(t, true)

	tests := []struct {
		name       string
		path       string
		middleware echo.MiddlewareFunc
		want       int
	}{
		{"scoped permission in the scope", "/workspaces/w1", f.handler.RequireScopedPermission("workspace", "workspace_id", "s"), 200},
		{"scoped permission in another scope", "/workspaces/w2", f.handler.RequireScopedPermission("workspace", "workspace_id", "s"), 403},
		{"unknown scope id denies", "/workspaces/nope", f.handler.RequireScopedPermission("workspace", "workspace_id", "s"), 403},
		{"other scope type denies", "/workspaces/w1", f.handler.RequireScopedPermission("project", "workspace_id", "s"), 403},
		{"missing route param denies", "/workspaces/w1", f.handler.RequireScopedPermission("workspace", "other", "s"), 403},
		{"global permission passes a scoped check", "/workspaces/w2", f.handler.RequireScopedPermission("workspace", "workspace_id", "a"), 200},
		{"global and scoped together", "/workspaces/w1", f.handler.RequireScopedPermission("workspace", "workspace_id", "a", "s"), 200},
		{"missing one of several", "/workspaces/w1", f.handler.RequireScopedPermission("workspace", "workspace_id", "s", "z"), 403},
		{"any scoped: one held", "/workspaces/w1", f.handler.RequireAnyScopedPermission("workspace", "workspace_id", "z", "s"), 200},
		{"any scoped: none held", "/workspaces/w1", f.handler.RequireAnyScopedPermission("workspace", "workspace_id", "y", "z"), 403},
		{"no permission required never grants", "/workspaces/w1", f.handler.RequireScopedPermission("workspace", "workspace_id"), 403},
		{"a scoped permission is not global", "/workspaces/w1", f.handler.RequirePermission("s"), 403},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := callPath(t, tt.path, auth, f.handler.Authenticate, tt.middleware)

			if got.status != tt.want {
				t.Errorf("status = %d, want %d", got.status, tt.want)
			}
		})
	}
}
