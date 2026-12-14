package configurations

import (
	"go-serviceboilerplate/commons/models"
	"os"
	"os/exec"
	"slices"
	"strings"
	"testing"
	"time"
)

func TestGetEnvInt(t *testing.T) {
	tests := []struct {
		name  string
		value *string
		want  int
	}{
		{name: "unset uses default", value: nil, want: 30},
		{name: "empty uses default", value: ptr(""), want: 30},
		{name: "explicit zero is kept", value: ptr("0"), want: 0},
		{name: "value is parsed", value: ptr("45"), want: 45},
		{name: "spaces are trimmed", value: ptr(" 7 "), want: 7},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if tt.value == nil {
				os.Unsetenv("TEST_INT")
			} else {
				t.Setenv("TEST_INT", *tt.value)
			}

			if got := GetEnvInt("TEST_INT", false, 30); got != tt.want {
				t.Errorf("GetEnvInt() = %d, want %d", got, tt.want)
			}
		})
	}
}

// Invalid values call log.Fatalf, so they run in a subprocess
func TestGetEnvIntInvalidExits(t *testing.T) {
	if value := os.Getenv("TEST_INT_SUBPROCESS"); value != "" {
		os.Setenv("TEST_INT", value)
		GetEnvInt("TEST_INT", false, 30)
		return
	}

	tests := []struct{ value, wantMessage string }{
		{value: "-1", wantMessage: "must not be negative"},
		{value: "abc", wantMessage: "must be a valid integer"},
	}

	for _, tt := range tests {
		t.Run(tt.value, func(t *testing.T) {
			cmd := exec.Command(os.Args[0], "-test.run=^TestGetEnvIntInvalidExits$")
			cmd.Env = append(os.Environ(), "TEST_INT_SUBPROCESS="+tt.value)
			output, err := cmd.CombinedOutput()

			if err == nil {
				t.Fatalf("expected exit with error for %q", tt.value)
			}
			if !strings.Contains(string(output), tt.wantMessage) {
				t.Errorf("output %q does not contain %q", output, tt.wantMessage)
			}
		})
	}
}

func TestGetEnvFileMode(t *testing.T) {
	os.Unsetenv("TEST_MODE")
	if got := GetEnvFileMode("TEST_MODE", 0o644); got != 0o644 {
		t.Errorf("unset: got %o, want 644", got)
	}

	t.Setenv("TEST_MODE", "0600")
	if got := GetEnvFileMode("TEST_MODE", 0o644); got != 0o600 {
		t.Errorf("0600: got %o, want 600", got)
	}
}

func TestGetPostgresEnvConfigUsesPrefix(t *testing.T) {
	t.Setenv("ANALYTICS_DB_DSN", "host=analytics")
	t.Setenv("ANALYTICS_DB_MAX_CONN", "5")
	t.Setenv("ANALYTICS_DB_AUTO_MIGRATE", "true")

	got := GetPostgresEnvConfig("analytics", "ANALYTICS_DB_")

	if got.Name != "analytics" || got.DSN != "host=analytics" || got.MaxConn != 5 || !got.AutoMigrate {
		t.Errorf("unexpected config: %+v", got)
	}
	if got.MaxConnIdle != 10 {
		t.Errorf("unset key should use its default, got MaxConnIdle=%d", got.MaxConnIdle)
	}
}

func ptr(s string) *string { return &s }

// Headers the frontend sends on every request must pass the browser's CORS preflight
func TestCORSAllowsFrontendHeaders(t *testing.T) {
	setRequiredEnv(t)

	allowed := GetENVConfig().Application.CORSConfig.AllowHeaders

	for _, header := range []string{"X-Client-Version", "Authorization", "Content-Type", "X-Request-Id"} {
		if !slices.Contains(allowed, header) {
			t.Errorf("CORS AllowHeaders is missing %q", header)
		}
	}
}


func setRequiredEnv(t *testing.T) {
	t.Helper()
	t.Setenv("PORT", "3000")
	t.Setenv("CLIENT_ID", "TEST")
	t.Setenv("JWT_SECRET", strings.Repeat("s", 32))
	t.Setenv("AUTH_ISSUER", "test-issuer")
	t.Setenv("AUTH_AUDIENCE", "test-audience")
}

func TestAuthEnvDefaults(t *testing.T) {
	setRequiredEnv(t)
	for _, key := range []string{"ACCESS_TOKEN_TTL", "BCRYPT_COST", "OAUTH_CLIENTS_FILE", "SUPERADMIN_EMAIL", "SUPERADMIN_PASSWORD", "SUPERADMIN_NAME",
		"MAILER", "SMTP_PORT", "SMTP_TLS", "AUTH_RATE_LIMIT_PER_MINUTE", "AUTH_RATE_LIMIT_BURST"} {
		t.Setenv(key, "")
	}

	cfg := GetENVConfig()

	if cfg.Auth.AccessTokenTTL != 10*time.Minute || cfg.Auth.BcryptCost != 12 || cfg.Auth.ClientsFile != "files/oauth_clients.json" {
		t.Errorf("unexpected auth defaults: %+v", cfg.Auth)
	}
	if cfg.Auth.Superadmin.Email != "" || cfg.Auth.Superadmin.Name != "Super Admin" {
		t.Errorf("unexpected superadmin defaults: %+v", cfg.Auth.Superadmin)
	}
	if cfg.Mailer.Driver != "none" || cfg.Mailer.SMTPPort != 587 || !cfg.Mailer.SMTPTLS {
		t.Errorf("unexpected mailer defaults: %+v", cfg.Mailer)
	}
	if cfg.RateLimit.PerMinute != 10 || cfg.RateLimit.Burst != 5 {
		t.Errorf("unexpected rate limit defaults: %+v", cfg.RateLimit)
	}
}

func TestSuperadminEmailIsLowercased(t *testing.T) {
	setRequiredEnv(t)
	t.Setenv("SUPERADMIN_EMAIL", "  Root@Example.COM ")

	if got := GetENVConfig().Auth.Superadmin.Email; got != "root@example.com" {
		t.Errorf("got %q, want root@example.com", got)
	}
}

func validAuth() (models.AuthConfig, models.MailerConfig) {
	return models.AuthConfig{
			JWTSecret: strings.Repeat("s", 32), Issuer: "iss", Audience: "aud", AccessTokenTTL: 10 * time.Minute, BcryptCost: 12,
		},
		models.MailerConfig{Driver: "none"}
}

func TestValidateAuthConfig(t *testing.T) {
	tests := []struct {
		name    string
		mutate  func(*models.AuthConfig, *models.MailerConfig)
		wantErr string // empty = valid
	}{
		{name: "valid", mutate: func(*models.AuthConfig, *models.MailerConfig) {}},
		{name: "short secret", mutate: func(a *models.AuthConfig, _ *models.MailerConfig) { a.JWTSecret = "short" }, wantErr: "JWT_SECRET must be at least 32 bytes"},
		{name: "empty issuer", mutate: func(a *models.AuthConfig, _ *models.MailerConfig) { a.Issuer = "" }, wantErr: "AUTH_ISSUER"},
		{name: "empty audience", mutate: func(a *models.AuthConfig, _ *models.MailerConfig) { a.Audience = "" }, wantErr: "AUTH_AUDIENCE"},
		{name: "zero ttl", mutate: func(a *models.AuthConfig, _ *models.MailerConfig) { a.AccessTokenTTL = 0 }, wantErr: "ACCESS_TOKEN_TTL"},
		{name: "bcrypt cost too low", mutate: func(a *models.AuthConfig, _ *models.MailerConfig) { a.BcryptCost = 9 }, wantErr: "BCRYPT_COST"},
		{name: "bcrypt cost too high", mutate: func(a *models.AuthConfig, _ *models.MailerConfig) { a.BcryptCost = 32 }, wantErr: "BCRYPT_COST"},
		{name: "log mailer", mutate: func(_ *models.AuthConfig, m *models.MailerConfig) { m.Driver = "log" }},
		{name: "invalid mailer", mutate: func(_ *models.AuthConfig, m *models.MailerConfig) { m.Driver = "sendgrid" }, wantErr: "MAILER must be one of"},
		{name: "smtp without host", mutate: func(_ *models.AuthConfig, m *models.MailerConfig) { m.Driver, m.From = "smtp", "a@b.c" }, wantErr: "SMTP_HOST"},
		{name: "smtp without from", mutate: func(_ *models.AuthConfig, m *models.MailerConfig) { m.Driver, m.SMTPHost = "smtp", "smtp.example.com" }, wantErr: "MAIL_FROM"},
		{name: "smtp complete", mutate: func(_ *models.AuthConfig, m *models.MailerConfig) {
			m.Driver, m.SMTPHost, m.From = "smtp", "smtp.example.com", "a@b.c"
		}},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			auth, mailer := validAuth()
			tt.mutate(&auth, &mailer)

			err := ValidateAuthConfig(auth, mailer)

			if tt.wantErr == "" {
				if err != nil {
					t.Fatalf("unexpected error: %v", err)
				}
				return
			}
			if err == nil || !strings.Contains(err.Error(), tt.wantErr) {
				t.Fatalf("error %v does not contain %q", err, tt.wantErr)
			}
		})
	}
}

func TestValidateAuthConfigNeverPrintsSecrets(t *testing.T) {
	auth, mailer := validAuth()
	auth.JWTSecret = "supersecret"

	err := ValidateAuthConfig(auth, mailer)
	if err == nil || strings.Contains(err.Error(), "supersecret") {
		t.Fatalf("error must exist and not contain the secret: %v", err)
	}
}

// A short JWT_SECRET must stop startup (log.Fatalf), so it runs in a subprocess
func TestShortJWTSecretExits(t *testing.T) {
	if os.Getenv("TEST_SHORT_SECRET_SUBPROCESS") != "" {
		GetENVConfig()
		return
	}

	cmd := exec.Command(os.Args[0], "-test.run=^TestShortJWTSecretExits$")
	cmd.Env = append(os.Environ(), "TEST_SHORT_SECRET_SUBPROCESS=1", "PORT=3000", "CLIENT_ID=TEST", "JWT_SECRET=short",
		"AUTH_ISSUER=i", "AUTH_AUDIENCE=a")
	output, err := cmd.CombinedOutput()

	if err == nil {
		t.Fatal("expected startup to fail with a short JWT_SECRET")
	}
	if !strings.Contains(string(output), "JWT_SECRET must be at least 32 bytes") {
		t.Errorf("unexpected output: %s", output)
	}
}

func TestGetLLMEnvConfig(t *testing.T) {
	tests := []struct {
		provider  string
		model     string
		wantModel string
	}{
		{provider: "anthropic", wantModel: "claude-opus-5-5"},
		{provider: "ollama", wantModel: "llama3.1"},
		{provider: "openai", wantModel: ""},
		{provider: "anthropic", model: "claude-sonnet-5-5", wantModel: "claude-sonnet-5-5"},
	}

	for _, tt := range tests {
		t.Run(tt.provider+"/"+tt.model, func(t *testing.T) {
			t.Setenv("LLM_PROVIDER", tt.provider)
			t.Setenv("LLM_MODEL", tt.model)

			if got := GetLLMEnvConfig("main", "LLM_").Model; got != tt.wantModel {
				t.Errorf("Model = %q, want %q", got, tt.wantModel)
			}
		})
	}
}

func TestGetLLMEnvConfigOptionalValues(t *testing.T) {
	t.Setenv("LLM_PROVIDER", "anthropic")
	t.Setenv("LLM_TEMPERATURE", "")
	t.Setenv("LLM_REFUSAL_FALLBACK", "")

	cfg := GetLLMEnvConfig("main", "LLM_")
	if cfg.Temperature != nil {
		t.Errorf("unset temperature must be nil, got %v", *cfg.Temperature)
	}
	if !cfg.RefusalFallback || cfg.Effort != "high" {
		t.Errorf("defaults: RefusalFallback=%v Effort=%q", cfg.RefusalFallback, cfg.Effort)
	}

	t.Setenv("LLM_TEMPERATURE", "0")
	t.Setenv("LLM_REFUSAL_FALLBACK", "false")
	cfg = GetLLMEnvConfig("main", "LLM_")
	if cfg.Temperature == nil || *cfg.Temperature != 0 {
		t.Errorf("explicit 0 temperature must be kept, got %v", cfg.Temperature)
	}
	if cfg.RefusalFallback {
		t.Error("LLM_REFUSAL_FALLBACK=false must disable it")
	}
}

func TestGetLLMEnvConfigUsesPrefix(t *testing.T) {
	t.Setenv("FAST_LLM_PROVIDER", "anthropic")
	t.Setenv("FAST_LLM_MODEL", "claude-haiku-5-5")
	t.Setenv("FAST_LLM_API_KEY", "fast-key")

	got := GetLLMEnvConfig("fast", "FAST_LLM_")

	if got.Name != "fast" || got.Model != "claude-haiku-5-5" || got.APIKey != "fast-key" {
		t.Errorf("unexpected config: %+v", got)
	}
}

func TestTrustedProxiesParsing(t *testing.T) {
	setRequiredEnv(t)

	t.Setenv("TRUSTED_PROXIES", "")
	if got := GetENVConfig().Application.TrustedProxies; len(got) != 0 {
		t.Errorf("default must trust no proxy, got %v", got)
	}

	t.Setenv("TRUSTED_PROXIES", " 10.0.0.0/8 , 192.0.2.1,,")
	if got := GetENVConfig().Application.TrustedProxies; len(got) != 2 || got[0] != "10.0.0.0/8" || got[1] != "192.0.2.1" {
		t.Errorf("got %v", got)
	}
}
