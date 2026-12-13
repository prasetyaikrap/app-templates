package oauth

import (
	"context"
	"crypto/sha256"
	"crypto/subtle"
	"errors"
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/infrastructures/security"
	"net/http"
	"slices"
	"strings"
	"time"
)

func invalidRequest(description string) *models.OAuthError {
	return models.NewOAuthError(models.OAuthErrorInvalidRequest, description, http.StatusBadRequest)
}

func invalidGrant(description string) *models.OAuthError {
	return models.NewOAuthError(models.OAuthErrorInvalidGrant, description, http.StatusBadRequest)
}

func accessDenied() *models.OAuthError {
	return models.NewOAuthError(models.OAuthErrorAccessDenied, "invalid credentials or access denied", http.StatusBadRequest)
}

func invalidClient(description string, status int) *models.OAuthError {
	return models.NewOAuthError(models.OAuthErrorInvalidClient, description, status)
}

// publicClient returns the public client that may use the grant, or an invalid_client error. An unknown client and a
// client that cannot use the grant look the same.
func (u *OAuthUsecase) publicClient(clientID, grant string) (*models.OAuthClient, error) {
	client, ok := u.clients.Get(clientID)
	if !ok || client.Type != models.OAuthClientTypePublic || !slices.Contains(client.Grants, grant) {
		return nil, invalidClient("unknown client or grant not allowed for this client", http.StatusBadRequest)
	}

	return client, nil
}

// checkRequiredPermission reports whether the user may log in through the client: always when the client has no
// required_permission, otherwise only when the user holds it.
func (u *OAuthUsecase) checkRequiredPermission(ctx context.Context, client *models.OAuthClient, userID string) error {
	if client.RequiredPermission == "" {
		return nil
	}

	access, err := u.rolesRepo.GetUserAccess(ctx, userID)
	if err != nil {
		if errors.Is(err, models.ErrUserNotFound) {
			return accessDenied()
		}

		return err
	}
	if !access.Permissions.Has(client.RequiredPermission) {
		return accessDenied()
	}

	return nil
}

func resolveScope(requested string, client *models.OAuthClient) (string, error) {
	scopes := strings.Fields(requested)
	for _, scope := range scopes {
		if !slices.Contains(client.AllowedScopes, scope) {
			return "", models.NewOAuthError(models.OAuthErrorInvalidScope, "scope not allowed for this client", http.StatusBadRequest)
		}
	}

	return strings.Join(scopes, " "), nil
}

func (u *OAuthUsecase) exchangeAuthorizationCode(ctx context.Context, req models.OAuthTokenRequest, meta models.OAuthClientMeta) (*models.TokenResponse, error) {
	if req.Code == "" || req.CodeVerifier == "" || req.ClientID == "" {
		return nil, invalidRequest("code, code_verifier and client_id are required")
	}

	client, err := u.publicClient(req.ClientID, models.OAuthGrantAuthorizationCode)
	if err != nil {
		return nil, err
	}

	code, err := u.oauthRepo.ConsumeCode(ctx, security.HashToken(req.Code))
	if err != nil {
		if errors.Is(err, models.ErrAuthorizationCodeInvalid) {
			u.configs.Logger.WarnContext(ctx, "Authorization code rejected: unknown, expired or already used", "client_id", client.ClientID, "ip", meta.IP)
			return nil, invalidGrant("authorization code is invalid, expired or already used")
		}

		return nil, err
	}
	if code.ClientID != client.ClientID {
		u.configs.Logger.WarnContext(ctx, "Authorization code presented by another client", "client_id", client.ClientID, "code_client_id", code.ClientID, "ip", meta.IP)
		return nil, invalidGrant("authorization code was issued to another client")
	}
	if !security.VerifyPKCES256(req.CodeVerifier, code.CodeChallenge) {
		return nil, invalidGrant("code_verifier does not match the code_challenge")
	}

	user, err := u.usersRepo.GetByID(ctx, code.UserID)
	if err != nil {
		if errors.Is(err, models.ErrUserNotFound) {
			return nil, invalidGrant("authorization code is invalid, expired or already used")
		}

		return nil, err
	}
	if user.SuspendedAt != nil {
		return nil, accessDenied()
	}

	refreshToken, err := security.RandomToken(randomTokenBytes)
	if err != nil {
		return nil, err
	}
	session := &models.OAuthSession{
		UserID:           user.ID,
		ClientID:         client.ClientID,
		RefreshTokenHash: security.HashToken(refreshToken),
		ExpiresAt:        time.Now().Add(refreshTokenTTL(client)),
		UserAgent:        meta.UserAgent,
		IP:               meta.IP,
	}
	if err := u.oauthRepo.CreateSession(ctx, session); err != nil {
		return nil, err
	}

	return u.userTokenResponse(user, client, session.ID, code.Scope, refreshToken)
}

func refreshTokenTTL(client *models.OAuthClient) time.Duration {
	return time.Duration(client.RefreshTokenTTLMinutes) * time.Minute
}

func (u *OAuthUsecase) userTokenResponse(user *models.User, client *models.OAuthClient, sessionID, scope, refreshToken string) (*models.TokenResponse, error) {
	accessToken, expiresIn, err := u.tokenManager.IssueUserAccessToken(models.UserTokenInput{
		UserID:        user.ID,
		ClientID:      client.ClientID,
		SessionID:     sessionID,
		Scope:         scope,
		EmailVerified: user.EmailVerifiedAt != nil,
	})
	if err != nil {
		return nil, err
	}

	return &models.TokenResponse{
		AccessToken:  accessToken,
		TokenType:    tokenTypeBearer,
		ExpiresIn:    int(expiresIn.Seconds()),
		RefreshToken: refreshToken,
		Scope:        scope,
	}, nil
}

// refresh rotates the refresh token and issues a new access token. The previous refresh token keeps working for
// 30 seconds, so concurrent refreshes from one app all succeed. Presenting an old token after that window is treated
// as theft: the whole session is revoked. Suspended users, revoked or expired sessions and users who lost the
// client's required_permission are refused.
func (u *OAuthUsecase) refresh(ctx context.Context, req models.OAuthTokenRequest) (*models.TokenResponse, error) {
	if req.RefreshToken == "" || req.ClientID == "" {
		return nil, invalidRequest("refresh_token and client_id are required")
	}

	client, err := u.publicClient(req.ClientID, models.OAuthGrantRefreshToken)
	if err != nil {
		return nil, err
	}

	presentedHash := security.HashToken(req.RefreshToken)
	session, err := u.oauthRepo.GetSessionByRefreshHash(ctx, presentedHash)
	if err != nil {
		if errors.Is(err, models.ErrSessionNotFound) {
			return nil, invalidGrant("refresh token is invalid")
		}

		return nil, err
	}
	if session.ClientID != client.ClientID || session.RevokedAt != nil || !session.ExpiresAt.After(time.Now()) {
		return nil, invalidGrant("refresh token is invalid")
	}

	if session.RefreshTokenHash != presentedHash && (session.RotatedAt == nil || time.Since(*session.RotatedAt) > refreshGraceWindow) {
		if err := u.oauthRepo.RevokeSession(ctx, session.ID); err != nil {
			return nil, err
		}
		u.configs.Logger.WarnContext(ctx, "Refresh token reuse detected, session revoked", "session_id", session.ID, "user_id", session.UserID, "client_id", client.ClientID)

		return nil, invalidGrant("refresh token is invalid")
	}

	user, err := u.usersRepo.GetByID(ctx, session.UserID)
	if err != nil {
		if errors.Is(err, models.ErrUserNotFound) {
			return nil, invalidGrant("refresh token is invalid")
		}

		return nil, err
	}
	if user.SuspendedAt != nil {
		return nil, accessDenied()
	}
	if err := u.checkRequiredPermission(ctx, client, user.ID); err != nil {
		return nil, err
	}

	newRefreshToken, err := security.RandomToken(randomTokenBytes)
	if err != nil {
		return nil, err
	}
	err = u.oauthRepo.RotateSession(ctx, session.ID, presentedHash, security.HashToken(newRefreshToken), time.Now().Add(refreshTokenTTL(client)), refreshGraceWindow)
	if err != nil {
		if errors.Is(err, models.ErrSessionRotationRejected) {
			return nil, invalidGrant("refresh token is invalid")
		}

		return nil, err
	}

	return u.userTokenResponse(user, client, session.ID, "", newRefreshToken)
}

// clientCredentials issues a service access token, without a refresh token. The client authenticates with HTTP Basic;
// its secret is compared in constant time. An empty scope means every scope the client is allowed, and requesting a
// scope outside allowed_scopes is refused.
func (u *OAuthUsecase) clientCredentials(req models.OAuthTokenRequest) (*models.TokenResponse, error) {
	if !req.HasBasicAuth {
		return nil, invalidClient("client authentication is required (HTTP Basic)", http.StatusUnauthorized)
	}

	client, known := u.clients.Get(req.BasicClientID)
	expectedSecret := ""
	if known {
		expectedSecret = client.ClientSecret
	}
	expected := sha256.Sum256([]byte(expectedSecret))
	provided := sha256.Sum256([]byte(req.BasicClientSecret))
	secretMatches := subtle.ConstantTimeCompare(expected[:], provided[:]) == 1

	if !known || !secretMatches || client.Type != models.OAuthClientTypeConfidential || !slices.Contains(client.Grants, models.OAuthGrantClientCredentials) {
		return nil, invalidClient("client authentication failed", http.StatusUnauthorized)
	}

	scopes := strings.Fields(req.Scope)
	if len(scopes) == 0 {
		scopes = slices.Clone(client.AllowedScopes)
	}
	for _, scope := range scopes {
		if !slices.Contains(client.AllowedScopes, scope) {
			return nil, models.NewOAuthError(models.OAuthErrorInvalidScope, "scope not allowed for this client", http.StatusBadRequest)
		}
	}

	accessToken, expiresIn, err := u.tokenManager.IssueServiceAccessToken(client.ClientID, scopes)
	if err != nil {
		return nil, err
	}

	return &models.TokenResponse{
		AccessToken: accessToken,
		TokenType:   tokenTypeBearer,
		ExpiresIn:   int(expiresIn.Seconds()),
		Scope:       strings.Join(scopes, " "),
	}, nil
}
