package security

import (
	"fmt"
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/infrastructures/configurations"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
)

type TokenManagerSecurity struct {
	secret         []byte
	issuer         string
	audience       string
	accessTokenTTL time.Duration
}

func NewTokenManagerSecurity(configs *configurations.Configs) *TokenManagerSecurity {
	auth := configs.Envs.Auth

	return &TokenManagerSecurity{
		secret:         []byte(auth.JWTSecret),
		issuer:         auth.Issuer,
		audience:       auth.Audience,
		accessTokenTTL: auth.AccessTokenTTL,
	}
}

// IssueUserAccessToken signs an access token for a logged-in user. It has no roles or permissions, those are checked in the database
func (t *TokenManagerSecurity) IssueUserAccessToken(u models.UserTokenInput) (string, time.Duration, error) {
	emailVerified := u.EmailVerified
	claims := t.newClaims(u.UserID, u.ClientID, u.Scope)
	claims.SessionID = u.SessionID
	claims.EmailVerified = &emailVerified

	return t.sign(claims)
}

// IssueServiceAccessToken signs an access token for a service (client_credentials): sub is the client ID, no sid or email_verified
func (t *TokenManagerSecurity) IssueServiceAccessToken(clientID string, scopes []string) (string, time.Duration, error) {
	return t.sign(t.newClaims(clientID, clientID, strings.Join(scopes, " ")))
}

func (t *TokenManagerSecurity) newClaims(subject, clientID, scope string) *models.AccessTokenClaims {
	now := time.Now()

	return &models.AccessTokenClaims{
		RegisteredClaims: jwt.RegisteredClaims{
			Issuer:    t.issuer,
			Audience:  jwt.ClaimStrings{t.audience},
			Subject:   subject,
			ID:        uuid.NewString(),
			IssuedAt:  jwt.NewNumericDate(now),
			NotBefore: jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(now.Add(t.accessTokenTTL)),
		},
		ClientID: clientID,
		Scope:    scope,
	}
}

func (t *TokenManagerSecurity) sign(claims *models.AccessTokenClaims) (string, time.Duration, error) {
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	token.Header["typ"] = accessTokenType

	signed, err := token.SignedString(t.secret)
	if err != nil {
		return "", 0, fmt.Errorf("token manager sign access token: %w", err)
	}

	return signed, t.accessTokenTTL, nil
}

// VerifyAccessToken accepts only HS256 tokens signed with JWT_SECRET, with header typ "at+jwt", the configured iss and aud,
// an exp claim that has not passed (30 s leeway) and a subject. Every failure wraps models.ErrInvalidAccessToken
func (t *TokenManagerSecurity) VerifyAccessToken(token string) (*models.AccessTokenClaims, error) {
	claims := &models.AccessTokenClaims{}

	parsed, err := jwt.ParseWithClaims(token, claims, func(*jwt.Token) (any, error) {
		return t.secret, nil
	},
		jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}),
		jwt.WithIssuer(t.issuer),
		jwt.WithAudience(t.audience),
		jwt.WithExpirationRequired(),
		jwt.WithLeeway(accessTokenLeeway),
	)
	if err != nil {
		return nil, fmt.Errorf("%w: %w", models.ErrInvalidAccessToken, err)
	}

	if typ, _ := parsed.Header["typ"].(string); typ != accessTokenType {
		return nil, fmt.Errorf("%w: unexpected typ header", models.ErrInvalidAccessToken)
	}
	if claims.Subject == "" || claims.ClientID == "" {
		return nil, fmt.Errorf("%w: missing sub or client_id", models.ErrInvalidAccessToken)
	}

	return claims, nil
}
