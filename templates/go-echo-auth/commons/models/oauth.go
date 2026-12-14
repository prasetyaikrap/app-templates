package models

import (
	"errors"

	"github.com/golang-jwt/jwt/v5"
)

const (
	OAuthClientTypePublic       = "public"
	OAuthClientTypeConfidential = "confidential"

	OAuthGrantAuthorizationCode = "authorization_code"
	OAuthGrantRefreshToken      = "refresh_token"
	OAuthGrantClientCredentials = "client_credentials"
)

const (
	OAuthErrorInvalidRequest       = "invalid_request"
	OAuthErrorInvalidClient        = "invalid_client"
	OAuthErrorInvalidGrant         = "invalid_grant"
	OAuthErrorInvalidScope         = "invalid_scope"
	OAuthErrorUnsupportedGrantType = "unsupported_grant_type"
	OAuthErrorAccessDenied         = "access_denied"
	OAuthErrorServerError          = "server_error"
)

var (
	ErrAuthenticationRequired = errors.New("authentication required")
	ErrAccessTokenRejected    = errors.New("access token is invalid or has expired")
	ErrServiceTokenNotAllowed = errors.New("this endpoint is for users, not services")
	ErrScopeMissing           = errors.New("the token does not have the required scope")
	ErrEmailNotVerified       = errors.New("email is not verified")
	ErrAccountSuspended       = errors.New("this account is suspended")
	ErrPermissionDenied       = errors.New("you do not have permission to do this")
)

const (
	UserTokenPurposeVerifyEmail   = "verify_email"
	UserTokenPurposeResetPassword = "reset_password"
)

var (
	ErrAuthorizationCodeInvalid = errors.New("authorization code is invalid, expired or already used")
	ErrSessionNotFound          = errors.New("session not found")
	ErrSessionRotationRejected  = errors.New("session cannot be rotated with this refresh token")
	ErrUserTokenInvalid         = errors.New("token is invalid, expired or already used")
)

var (
	ErrInvalidAccessToken = errors.New("invalid access token")
)

// AccessTokenClaims are the claims of every access token. User tokens carry a session ID (sid) and email_verified,
// service tokens (client_credentials) carry neither. Roles and permissions are never in the token (checked in the database)
type AccessTokenClaims struct {
	jwt.RegisteredClaims
	ClientID      string `json:"client_id"`
	SessionID     string `json:"sid,omitempty"`
	Scope         string `json:"scope"`
	EmailVerified *bool  `json:"email_verified,omitempty"`
}

// IsService reports whether the token was issued to a service (no user session)
func (c *AccessTokenClaims) IsService() bool {
	return c.SessionID == ""
}

// UserTokenInput is what the token manager needs to issue a user access token
type UserTokenInput struct {
	UserID        string
	ClientID      string
	SessionID     string
	Scope         string
	EmailVerified bool
}

// TokenResponse is the RFC 6749 §5.1 body of /oauth/token. RefreshToken is empty for client_credentials
type TokenResponse struct {
	AccessToken  string `json:"access_token"`
	TokenType    string `json:"token_type"`
	ExpiresIn    int    `json:"expires_in"`
	RefreshToken string `json:"refresh_token,omitempty"`
	Scope        string `json:"scope"`
}

type OAuthClient struct {
	ClientID               string   `json:"client_id"`
	Name                   string   `json:"name"`
	Type                   string   `json:"type"`
	AllowedOrigins         []string `json:"allowed_origins"`
	Grants                 []string `json:"grants"`
	RequiredPermission     string   `json:"required_permission"`
	AllowedScopes          []string `json:"allowed_scopes"`
	ClientSecretEnv        string   `json:"client_secret_env"`
	ClientSecret           string   `json:"-"`
	VerifyEmailURL         string   `json:"verify_email_url"`
	ResetPasswordURL       string   `json:"reset_password_url"`
	RefreshTokenTTLMinutes int      `json:"refresh_token_ttl_minutes"`
}

type OAuthError struct {
	Code        string
	Description string
	Status      int
}

func (e *OAuthError) Error() string {
	return e.Code + ": " + e.Description
}

func NewOAuthError(code, description string, status int) *OAuthError {
	return &OAuthError{Code: code, Description: description, Status: status}
}

// OAuthErrorResponse is the RFC 6749 §5.2 body of /oauth/token errors, plus the standard code and message members
type OAuthErrorResponse struct {
	Code             int    `json:"code"`
	Message          string `json:"message"`
	Error            string `json:"error"`
	ErrorDescription string `json:"error_description,omitempty"`
}

type OAuthAuthorizeRequest struct {
	ClientID            string `json:"client_id" form:"client_id"`
	Email               string `json:"email" form:"email"`
	Password            string `json:"password" form:"password"`
	CodeChallenge       string `json:"code_challenge" form:"code_challenge"`
	CodeChallengeMethod string `json:"code_challenge_method" form:"code_challenge_method"`
	Scope               string `json:"scope" form:"scope"`
}

type OAuthAuthorizeResponse struct {
	AuthorizationCode string `json:"authorization_code"`
	ExpiresIn         int    `json:"expires_in"`
}

type OAuthTokenRequest struct {
	GrantType         string
	Code              string
	CodeVerifier      string
	ClientID          string
	RefreshToken      string
	Scope             string
	HasBasicAuth      bool
	BasicClientID     string
	BasicClientSecret string
}

type OAuthRevokeRequest struct {
	Token         string
	TokenTypeHint string
	ClientID      string
}

type OAuthClientMeta struct {
	IP        string
	UserAgent string
}
