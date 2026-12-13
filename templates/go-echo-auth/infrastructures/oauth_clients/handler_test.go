package oauth_clients_test

import (
	"go-serviceboilerplate/commons/constants"
	"go-serviceboilerplate/infrastructures/oauth_clients"
	"os"
	"slices"
	"strings"
	"testing"
)

const goodSecret = "0123456789abcdef0123456789abcdef"

func parse(t *testing.T, content string) (*oauth_clients.Registry, error) {
	t.Helper()
	return oauth_clients.ParseRegistry([]byte(content), constants.PERMISSION_CATALOG)
}

func TestDefaultsAreApplied(t *testing.T) {
	t.Setenv("SVC_SECRET", goodSecret)
	registry, err := parse(t, `[
		{"client_id": "web"},
		{"client_id": "svc", "type": "confidential", "client_secret_env": "SVC_SECRET"}
	]`)
	if err != nil {
		t.Fatal(err)
	}

	web, _ := registry.Get("web")
	if web.Type != "public" || !slices.Equal(web.Grants, []string{"authorization_code", "refresh_token"}) || web.RefreshTokenTTLMinutes != 10080 {
		t.Errorf("public defaults: %+v", web)
	}
	svc, _ := registry.Get("svc")
	if !slices.Equal(svc.Grants, []string{"client_credentials"}) || svc.ClientSecret != goodSecret {
		t.Errorf("confidential defaults: %+v", svc)
	}
}

func TestInvalidFiles(t *testing.T) {
	t.Setenv("GOOD_SECRET", goodSecret)
	t.Setenv("SHORT_SECRET", "short")
	os.Unsetenv("MISSING_SECRET")

	tests := []struct {
		name    string
		content string
		wantErr string
	}{
		{"not json", `{`, "not valid"},
		{"not an array", `{"client_id": "web"}`, "not valid"},
		{"unknown field", `[{"client_id": "web", "allowed_origin": []}]`, "unknown field"},
		{"missing client id", `[{"name": "x"}]`, "no client_id"},
		{"duplicate client id", `[{"client_id": "web"}, {"client_id": "web"}]`, `"web" is defined twice`},
		{"bad type", `[{"client_id": "web", "type": "secret"}]`, "type must be"},
		{"public with client_credentials", `[{"client_id": "web", "grants": ["client_credentials"]}]`, "cannot use the grant"},
		{"confidential with authorization_code", `[{"client_id": "s", "type": "confidential", "client_secret_env": "GOOD_SECRET", "grants": ["authorization_code"]}]`, "cannot use the grant"},
		{"unknown grant", `[{"client_id": "web", "grants": ["password"]}]`, "cannot use the grant"},
		{"origin with path", `[{"client_id": "web", "allowed_origins": ["https://app.example.com/app"]}]`, "origin only"},
		{"origin without scheme", `[{"client_id": "web", "allowed_origins": ["app.example.com"]}]`, "must look like"},
		{"wildcard origin", `[{"client_id": "web", "allowed_origins": ["*"]}]`, "must look like"},
		{"bad verify url", `[{"client_id": "web", "verify_email_url": "not a url"}]`, "verify_email_url"},
		{"https url without host", `[{"client_id": "web", "reset_password_url": "https:///reset"}]`, "reset_password_url"},
		{"negative ttl", `[{"client_id": "web", "refresh_token_ttl_minutes": -1}]`, "must not be negative"},
		{"unknown required permission", `[{"client_id": "admin", "required_permission": "nope"}]`, `required_permission "nope" is not in the permission catalog`},
		{"public with secret env", `[{"client_id": "web", "client_secret_env": "GOOD_SECRET"}]`, "remove client_secret_env"},
		{"public with scopes", `[{"client_id": "web", "allowed_scopes": ["users:read"]}]`, "allowed_scopes is for service clients"},
		{"confidential without secret env", `[{"client_id": "s", "type": "confidential"}]`, "needs client_secret_env"},
		{"secret env not set", `[{"client_id": "s", "type": "confidential", "client_secret_env": "MISSING_SECRET"}]`, "MISSING_SECRET is not set"},
		{"secret too short", `[{"client_id": "s", "type": "confidential", "client_secret_env": "SHORT_SECRET"}]`, "at least 32 bytes"},
		{"scope with space", `[{"client_id": "s", "type": "confidential", "client_secret_env": "GOOD_SECRET", "allowed_scopes": ["a b"]}]`, "invalid scope"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := parse(t, tt.content)
			if err == nil || !strings.Contains(err.Error(), tt.wantErr) {
				t.Fatalf("error %v does not contain %q", err, tt.wantErr)
			}
			if strings.Contains(err.Error(), goodSecret) || strings.Contains(err.Error(), "short\"") {
				t.Errorf("the error must not contain secret values: %v", err)
			}
		})
	}
}

func TestAllowedOriginsUnionWithoutDuplicates(t *testing.T) {
	registry, err := parse(t, `[
		{"client_id": "a", "allowed_origins": ["https://x.com", "http://localhost:3000"]},
		{"client_id": "b", "allowed_origins": ["http://localhost:3000", "https://y.com"]},
		{"client_id": "c"}
	]`)
	if err != nil {
		t.Fatal(err)
	}

	want := []string{"https://x.com", "http://localhost:3000", "https://y.com"}
	if got := registry.AllowedOrigins(); !slices.Equal(got, want) {
		t.Errorf("got %v, want %v", got, want)
	}

	none, _ := parse(t, `[{"client_id": "ios"}]`)
	if got := none.AllowedOrigins(); len(got) != 0 {
		t.Errorf("no browser clients must give no origins, got %v", got)
	}
	if _, ok := none.Get("nope"); ok {
		t.Error("an unknown client must not be found")
	}
}
