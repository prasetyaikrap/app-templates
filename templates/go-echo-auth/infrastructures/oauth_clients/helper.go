package oauth_clients

import (
	"errors"
	"fmt"
	"go-serviceboilerplate/commons/models"
	"io/fs"
	"net/url"
	"os"
	"slices"
	"strings"
)

func normalizeAndValidate(client *models.OAuthClient, permissions map[string]struct{}) error {
	if client.ClientID == "" {
		return models.ErrOAuthClientNoID
	}
	id := client.ClientID

	if client.Type == "" {
		client.Type = models.OAuthClientTypePublic
	}
	if client.Type != models.OAuthClientTypePublic && client.Type != models.OAuthClientTypeConfidential {
		return fmt.Errorf("client %q: type must be %q or %q", id, models.OAuthClientTypePublic, models.OAuthClientTypeConfidential)
	}

	allowedGrants := []string{models.OAuthGrantAuthorizationCode, models.OAuthGrantRefreshToken}
	if client.Type == models.OAuthClientTypeConfidential {
		allowedGrants = []string{models.OAuthGrantClientCredentials}
	}
	if len(client.Grants) == 0 {
		client.Grants = slices.Clone(allowedGrants)
	}
	for _, grant := range client.Grants {
		if !slices.Contains(allowedGrants, grant) {
			return fmt.Errorf("client %q: a %s client cannot use the grant %q (allowed: %s)", id, client.Type, grant, strings.Join(allowedGrants, ", "))
		}
	}

	for _, origin := range client.AllowedOrigins {
		if err := validateOrigin(origin); err != nil {
			return fmt.Errorf("client %q: allowed_origins: %w", id, err)
		}
	}
	for field, value := range map[string]string{"verify_email_url": client.VerifyEmailURL, "reset_password_url": client.ResetPasswordURL} {
		if value == "" {
			continue
		}
		if err := validateURL(value); err != nil {
			return fmt.Errorf("client %q: %s: %w", id, field, err)
		}
	}

	if client.RefreshTokenTTLMinutes < 0 {
		return fmt.Errorf("client %q: refresh_token_ttl_minutes must not be negative", id)
	}
	if client.RefreshTokenTTLMinutes == 0 {
		client.RefreshTokenTTLMinutes = defaultRefreshTokenTTLMinutes
	}

	if client.RequiredPermission != "" {
		if _, ok := permissions[client.RequiredPermission]; !ok {
			return fmt.Errorf("client %q: required_permission %q is not in the permission catalog", id, client.RequiredPermission)
		}
	}

	for _, scope := range client.AllowedScopes {
		if scope == "" || strings.ContainsAny(scope, " \t\r\n\"\\") {
			return fmt.Errorf("client %q: allowed_scopes contains an invalid scope %q", id, scope)
		}
	}

	return validateSecret(client)
}

func validateSecret(client *models.OAuthClient) error {
	if client.Type == models.OAuthClientTypePublic {
		if client.ClientSecretEnv != "" {
			return fmt.Errorf("client %q: a public client has no secret, remove client_secret_env", client.ClientID)
		}
		if len(client.AllowedScopes) > 0 {
			return fmt.Errorf("client %q: allowed_scopes is for service clients, users are authorised by permissions", client.ClientID)
		}

		return nil
	}

	if client.ClientSecretEnv == "" {
		return fmt.Errorf("client %q: a confidential client needs client_secret_env, the name of the environment variable holding its secret", client.ClientID)
	}
	secret := os.Getenv(client.ClientSecretEnv)
	if secret == "" {
		return fmt.Errorf("client %q: environment variable %s is not set", client.ClientID, client.ClientSecretEnv)
	}
	if len(secret) < minClientSecretBytes {
		return fmt.Errorf("client %q: environment variable %s must be at least %d bytes (got %d)", client.ClientID, client.ClientSecretEnv, minClientSecretBytes, len(secret))
	}
	client.ClientSecret = secret

	return nil
}

func validateOrigin(origin string) error {
	parsed, err := url.Parse(origin)
	if err != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") || parsed.Host == "" {
		return fmt.Errorf("%q must look like https://app.example.com", origin)
	}
	if parsed.Path != "" || parsed.RawQuery != "" || parsed.Fragment != "" || parsed.User != nil {
		return fmt.Errorf("%q must be an origin only (scheme, host and port, no path)", origin)
	}

	return nil
}

func validateURL(value string) error {
	parsed, err := url.Parse(value)
	if err != nil || parsed.Scheme == "" {
		return fmt.Errorf("%q is not a valid URL", value)
	}
	if (parsed.Scheme == "http" || parsed.Scheme == "https") && parsed.Host == "" {
		return fmt.Errorf("%q has no host", value)
	}
	if parsed.Host == "" && parsed.Opaque == "" {
		return fmt.Errorf("%q is not a valid URL", value)
	}

	return nil
}

// loadRegistryFile reads and validates an OAuth clients file, resolves each confidential client's secret from its
// client_secret_env variable, and returns the registry or an error that names the client and the field.
// catalog is the permission catalog that every required_permission must belong to.
func loadRegistryFile(path string, catalog []models.PermissionDefinition) (*Registry, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		if errors.Is(err, fs.ErrNotExist) {
			return nil, fmt.Errorf("OAuth clients file %q does not exist: copy files/oauth_clients.example.json to that path and adjust it", path)
		}

		return nil, fmt.Errorf("read OAuth clients file %q: %w", path, err)
	}

	return ParseRegistry(data, catalog)
}
