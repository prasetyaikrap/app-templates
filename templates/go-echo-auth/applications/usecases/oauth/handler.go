package oauth

import (
	"context"
	"errors"
	"fmt"
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/infrastructures/configurations"
	"go-serviceboilerplate/infrastructures/oauth_clients"
	repositoryOAuth "go-serviceboilerplate/infrastructures/repositories/oauth"
	repositoryRolePermissions "go-serviceboilerplate/infrastructures/repositories/role_permissions"
	repositoryUsers "go-serviceboilerplate/infrastructures/repositories/users"
	"go-serviceboilerplate/infrastructures/security"
	"net/http"
	"time"
)

type OAuthUsecase struct {
	configs      *configurations.Configs
	clients      *oauth_clients.Registry
	usersRepo    *repositoryUsers.UsersRepositories
	rolesRepo    *repositoryRolePermissions.RolePermissionsRepositories
	oauthRepo    *repositoryOAuth.OAuthRepositories
	tokenManager *security.TokenManagerSecurity
	passwordHash *security.PasswordHashSecurity
}

func NewOAuthUsecase(
	configs *configurations.Configs,
	clients *oauth_clients.Registry,
	usersRepo *repositoryUsers.UsersRepositories,
	rolesRepo *repositoryRolePermissions.RolePermissionsRepositories,
	oauthRepo *repositoryOAuth.OAuthRepositories,
	tokenManager *security.TokenManagerSecurity,
	passwordHash *security.PasswordHashSecurity,
) *OAuthUsecase {
	return &OAuthUsecase{configs, clients, usersRepo, rolesRepo, oauthRepo, tokenManager, passwordHash}
}

// Authorize checks the user's email and password and returns a one-minute authorization code bound to the client and
// the PKCE code challenge. A wrong email, a wrong password, a suspended account and a missing required_permission all
// give the same access_denied, so the response never tells which accounts exist. Superadmin logins are logged at WARN.
func (u *OAuthUsecase) Authorize(ctx context.Context, req models.OAuthAuthorizeRequest, meta models.OAuthClientMeta) (*models.OAuthAuthorizeResponse, error) {
	if req.ClientID == "" || req.Email == "" || req.Password == "" || req.CodeChallenge == "" {
		return nil, invalidRequest("client_id, email, password and code_challenge are required")
	}

	client, err := u.publicClient(req.ClientID, models.OAuthGrantAuthorizationCode)
	if err != nil {
		return nil, err
	}
	if req.CodeChallengeMethod != codeChallengeMethodS256 {
		return nil, invalidRequest("code_challenge_method must be S256")
	}
	if !codeChallengePattern.MatchString(req.CodeChallenge) {
		return nil, invalidRequest("code_challenge must be the base64url SHA-256 of the code_verifier")
	}
	scope, err := resolveScope(req.Scope, client)
	if err != nil {
		return nil, err
	}

	user, err := u.usersRepo.GetByEmail(ctx, req.Email)
	if err != nil {
		if errors.Is(err, models.ErrUserNotFound) {
			u.passwordHash.DummyCompare(req.Password)
			return nil, accessDenied()
		}

		return nil, err
	}
	if err := u.passwordHash.Compare(user.PasswordHash, req.Password); err != nil {
		if security.IsMismatch(err) {
			return nil, accessDenied()
		}

		return nil, fmt.Errorf("oauth authorize compare password: %w", err)
	}
	if user.SuspendedAt != nil {
		return nil, accessDenied()
	}
	if err := u.checkRequiredPermission(ctx, client, user.ID); err != nil {
		return nil, err
	}

	if user.IsSystem {
		u.configs.Logger.WarnContext(ctx, "break-glass superadmin login", "client_id", client.ClientID, "ip", meta.IP)
	}

	code, err := security.RandomToken(randomTokenBytes)
	if err != nil {
		return nil, err
	}
	err = u.oauthRepo.CreateCode(ctx, &models.OAuthAuthorizationCode{
		CodeHash:      security.HashToken(code),
		ClientID:      client.ClientID,
		UserID:        user.ID,
		CodeChallenge: req.CodeChallenge,
		Scope:         scope,
		ExpiresAt:     time.Now().Add(authorizationCodeTTL),
	})
	if err != nil {
		return nil, err
	}

	return &models.OAuthAuthorizeResponse{AuthorizationCode: code, ExpiresIn: authorizationCodeTTLSeconds}, nil
}

// Token issues tokens for the requested grant: authorization_code, refresh_token or client_credentials. Failures are
// returned as *models.OAuthError with an RFC 6749 error code.
func (u *OAuthUsecase) Token(ctx context.Context, req models.OAuthTokenRequest, meta models.OAuthClientMeta) (*models.TokenResponse, error) {
	switch req.GrantType {
	case models.OAuthGrantAuthorizationCode:
		return u.exchangeAuthorizationCode(ctx, req, meta)
	case models.OAuthGrantRefreshToken:
		return u.refresh(ctx, req)
	case models.OAuthGrantClientCredentials:
		return u.clientCredentials(req)
	case "":
		return nil, invalidRequest("grant_type is required")
	default:
		return nil, models.NewOAuthError(models.OAuthErrorUnsupportedGrantType, "grant_type is not supported", http.StatusBadRequest)
	}
}

// Revoke revokes the session of a refresh token (RFC 7009). It never tells whether the token existed: unknown
// tokens, tokens of another client and failures all look like success to the caller, and failures are logged.
func (u *OAuthUsecase) Revoke(ctx context.Context, req models.OAuthRevokeRequest) {
	if req.Token == "" || req.ClientID == "" {
		return
	}

	session, err := u.oauthRepo.GetSessionByRefreshHash(ctx, security.HashToken(req.Token))
	if err != nil {
		if !errors.Is(err, models.ErrSessionNotFound) {
			u.configs.Logger.ErrorContext(ctx, "Revoke lookup failed", "error", err)
		}
		return
	}
	if session.ClientID != req.ClientID {
		return
	}

	if err := u.oauthRepo.RevokeSession(ctx, session.ID); err != nil {
		u.configs.Logger.ErrorContext(ctx, "Revoke failed", "session_id", session.ID, "error", err)
	}
}
