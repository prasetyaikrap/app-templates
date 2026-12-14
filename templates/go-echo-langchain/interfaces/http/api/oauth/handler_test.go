package oauth_test

import (
	"encoding/json"
	"go-serviceboilerplate/commons/constants"
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/commons/utils"
	"go-serviceboilerplate/infrastructures/configurations"
	"go-serviceboilerplate/infrastructures/databases"
	"go-serviceboilerplate/infrastructures/databases/postgres/testdb"
	"go-serviceboilerplate/infrastructures/oauth_clients"
	repositoryOAuth "go-serviceboilerplate/infrastructures/repositories/oauth"
	repositoryRolePermissions "go-serviceboilerplate/infrastructures/repositories/role_permissions"
	repositoryUsers "go-serviceboilerplate/infrastructures/repositories/users"
	"go-serviceboilerplate/infrastructures/security"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	usecaseOAuth "go-serviceboilerplate/applications/usecases/oauth"
	oauthAPI "go-serviceboilerplate/interfaces/http/api/oauth"
	noStoreMiddleware "go-serviceboilerplate/interfaces/http/middlewares/no_store"

	"github.com/labstack/echo/v4"
)

const clientsJSON = `[
	{"client_id": "web", "name": "Web"},
	{"client_id": "billing-service", "type": "confidential", "client_secret_env": "BILLING_SERVICE_SECRET", "allowed_scopes": ["users:read"]}
]`

func newServer(t *testing.T) *echo.Echo {
	t.Helper()
	t.Setenv("BILLING_SERVICE_SECRET", "billing-secret-0123456789abcdef0123456789")

	db := testdb.Open(t)
	testdb.Seed(t, db)
	configs := &configurations.Configs{
		Envs: &models.ENVConfig{Auth: models.AuthConfig{
			JWTSecret: "0123456789abcdef0123456789abcdef", Issuer: "iss", Audience: "aud", AccessTokenTTL: 10 * time.Minute, BcryptCost: 10,
		}},
		Logger: configurations.NewSlogLogger(),
	}
	registry, err := oauth_clients.ParseRegistry([]byte(clientsJSON), constants.PERMISSION_CATALOG)
	if err != nil {
		t.Fatal(err)
	}
	dbInstances := &databases.DatabaseInstance{MainDB: db}
	uc := usecaseOAuth.NewOAuthUsecase(configs, registry, repositoryUsers.NewUsersRepositories(dbInstances), repositoryRolePermissions.NewRolePermissionsRepositories(dbInstances),
		repositoryOAuth.NewOAuthRepositories(dbInstances), security.NewTokenManagerSecurity(configs), security.NewPasswordHashSecurity(configs))

	e := echo.New()
	e.HTTPErrorHandler = utils.HttpErrorHandler
	oauthAPI.NewOAuthHandler(configs, uc).RegisterRoutes(e.Group("/oauth", noStoreMiddleware.NewNoStoreMiddleware()), func(next echo.HandlerFunc) echo.HandlerFunc { return next })

	return e
}

func postForm(e *echo.Echo, path string, form url.Values, basic ...string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodPost, path, strings.NewReader(form.Encode()))
	req.Header.Set(echo.HeaderContentType, echo.MIMEApplicationForm)
	if len(basic) == 2 {
		req.SetBasicAuth(basic[0], basic[1])
	}
	rec := httptest.NewRecorder()
	e.ServeHTTP(rec, req)

	return rec
}

func errorBody(t *testing.T, rec *httptest.ResponseRecorder) models.OAuthErrorResponse {
	t.Helper()

	var body models.OAuthErrorResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("not an OAuth error body: %q", rec.Body.String())
	}

	return body
}

func standardErrorCode(t *testing.T, rec *httptest.ResponseRecorder) string {
	t.Helper()

	var body struct {
		Error struct {
			Data struct {
				Error string `json:"error"`
			} `json:"data"`
		} `json:"error"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("not an error body: %q", rec.Body.String())
	}

	return body.Error.Data.Error
}

func TestEveryOAuthResponseIsNotCacheable(t *testing.T) {
	e := newServer(t)

	for _, path := range []string{"/oauth/token", "/oauth/revoke"} {
		rec := postForm(e, path, url.Values{})
		if rec.Header().Get("Cache-Control") != "no-store" || rec.Header().Get("Pragma") != "no-cache" {
			t.Errorf("%s: Cache-Control %q Pragma %q", path, rec.Header().Get("Cache-Control"), rec.Header().Get("Pragma"))
		}
	}
}

func TestTokenErrorsAreRFC6749Bodies(t *testing.T) {
	e := newServer(t)

	rec := postForm(e, "/oauth/token", url.Values{"grant_type": {"password"}})
	if rec.Code != http.StatusBadRequest || errorBody(t, rec).Error != "unsupported_grant_type" {
		t.Errorf("unsupported grant: %d %s", rec.Code, rec.Body.String())
	}

	rec = postForm(e, "/oauth/token", url.Values{"grant_type": {"authorization_code"}, "client_id": {"web"}, "code": {"nope"}, "code_verifier": {"x"}, "redirect_uri": {""}})
	if rec.Code != http.StatusBadRequest || errorBody(t, rec).Error == "" {
		t.Errorf("bad code: %d %s", rec.Code, rec.Body.String())
	}
	if rec.Header().Get("WWW-Authenticate") != "" {
		t.Error("a 400 must not carry a challenge")
	}
}

func TestInvalidClientOnClientCredentialsIs401WithBasicChallenge(t *testing.T) {
	e := newServer(t)

	rec := postForm(e, "/oauth/token", url.Values{"grant_type": {"client_credentials"}}, "billing-service", "wrong-secret")
	if rec.Code != http.StatusUnauthorized || errorBody(t, rec).Error != "invalid_client" {
		t.Fatalf("got %d %s", rec.Code, rec.Body.String())
	}
	if !strings.HasPrefix(rec.Header().Get("WWW-Authenticate"), "Basic") {
		t.Errorf("WWW-Authenticate = %q", rec.Header().Get("WWW-Authenticate"))
	}
}

func TestClientCredentialsIssuesAnAccessTokenOnly(t *testing.T) {
	e := newServer(t)

	rec := postForm(e, "/oauth/token", url.Values{"grant_type": {"client_credentials"}, "scope": {"users:read"}}, "billing-service", "billing-secret-0123456789abcdef0123456789")
	if rec.Code != http.StatusOK {
		t.Fatalf("got %d %s", rec.Code, rec.Body.String())
	}
	var body map[string]any
	json.Unmarshal(rec.Body.Bytes(), &body)
	if body["access_token"] == "" || body["token_type"] != "Bearer" || body["refresh_token"] != nil {
		t.Errorf("unexpected body: %v", body)
	}
}

func TestAuthorizeWithABadBodyIsAnOAuthError(t *testing.T) {
	e := newServer(t)

	req := httptest.NewRequest(http.MethodPost, "/oauth/authorize", strings.NewReader("{not json"))
	req.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
	rec := httptest.NewRecorder()
	e.ServeHTTP(rec, req)

	if rec.Code != http.StatusBadRequest || standardErrorCode(t, rec) != "invalid_request" {
		t.Errorf("got %d %s", rec.Code, rec.Body.String())
	}
}
