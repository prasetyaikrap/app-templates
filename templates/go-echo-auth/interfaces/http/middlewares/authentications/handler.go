package authentications

import (
	"context"
	"fmt"
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/commons/utils"
	"slices"
	"strings"

	"github.com/labstack/echo/v4"
)

type TokenVerifier interface {
	VerifyAccessToken(token string) (*models.AccessTokenClaims, error)
}

type AccessLoader interface {
	GetUserAccess(ctx context.Context, userID string) (*models.UserAccess, error)
}

type AuthenticationsMiddleware struct {
	verifier TokenVerifier
	access   AccessLoader
}

func NewAuthenticationsMiddleware(verifier TokenVerifier, access AccessLoader) *AuthenticationsMiddleware {
	return &AuthenticationsMiddleware{verifier, access}
}

// Authenticate requires a valid Bearer access token (the scheme is case-insensitive) and stores its claims in the
// request ctx (utils.AccessTokenClaimsFromContext). Both user and service tokens pass. A missing header gives 401
// with a bare Bearer challenge, an invalid or expired token gives 401 with error="invalid_token".
func (m *AuthenticationsMiddleware) Authenticate(next echo.HandlerFunc) echo.HandlerFunc {
	return func(c echo.Context) error {
		header := c.Request().Header.Get(echo.HeaderAuthorization)
		token, ok := bearerToken(header)
		if !ok {
			return unauthorized(c, "", models.ErrAuthenticationRequired)
		}

		claims, err := m.verifier.VerifyAccessToken(token)
		if err != nil {
			return unauthorized(c, "invalid_token", models.ErrAccessTokenRejected)
		}

		utils.SetRequestContext(c, utils.WithAccessTokenClaims(c.Request().Context(), claims))

		return next(c)
	}
}

// OptionalAuthentication stores the claims of a valid Bearer token when there is one and never rejects the request.
func (m *AuthenticationsMiddleware) OptionalAuthentication(next echo.HandlerFunc) echo.HandlerFunc {
	return func(c echo.Context) error {
		if token, ok := bearerToken(c.Request().Header.Get(echo.HeaderAuthorization)); ok {
			if claims, err := m.verifier.VerifyAccessToken(token); err == nil {
				utils.SetRequestContext(c, utils.WithAccessTokenClaims(c.Request().Context(), claims))
			}
		}

		return next(c)
	}
}

// RequireUser answers 403 when the token belongs to a service (client_credentials) instead of a user. Use it after
// Authenticate on user routes.
func (m *AuthenticationsMiddleware) RequireUser(next echo.HandlerFunc) echo.HandlerFunc {
	return func(c echo.Context) error {
		if _, err := userClaims(c); err != nil {
			return err
		}

		return next(c)
	}
}

// RequireScope answers 403 insufficient_scope unless the token carries the scope. For service-to-service routes.
func (m *AuthenticationsMiddleware) RequireScope(scope string) echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c echo.Context) error {
			claims, ok := utils.AccessTokenClaimsFromContext(c.Request().Context())
			if !ok {
				return unauthorized(c, "", models.ErrAuthenticationRequired)
			}
			if !slices.Contains(strings.Fields(claims.Scope), scope) {
				c.Response().Header().Set(echo.HeaderWWWAuthenticate, fmt.Sprintf(`Bearer error="insufficient_scope", scope="%s"`, scope))

				return forbidden(models.ErrScopeMissing)
			}

			return next(c)
		}
	}
}

// RequireVerifiedEmail answers 403 unless the user's email was verified when the token was issued. Apps apply it to
// the routes that need a verified email.
func (m *AuthenticationsMiddleware) RequireVerifiedEmail(next echo.HandlerFunc) echo.HandlerFunc {
	return func(c echo.Context) error {
		claims, err := userClaims(c)
		if err != nil {
			return err
		}
		if claims.EmailVerified == nil || !*claims.EmailVerified {
			return forbidden(models.ErrEmailNotVerified)
		}

		return next(c)
	}
}

// RequirePermission requires the user to hold every one of the permissions globally. See requireAccess.
func (m *AuthenticationsMiddleware) RequirePermission(permissions ...string) echo.MiddlewareFunc {
	return m.requireAccess(func(access *models.UserAccess, _ echo.Context) bool { return access.Global.HasAll(permissions...) })
}

// RequireAnyPermission requires the user to hold at least one of the permissions globally. See requireAccess.
func (m *AuthenticationsMiddleware) RequireAnyPermission(permissions ...string) echo.MiddlewareFunc {
	return m.requireAccess(func(access *models.UserAccess, _ echo.Context) bool { return access.Global.HasAny(permissions...) })
}

// RequireScopedPermission requires the user to hold every one of the permissions inside a scope: the scope id is
// the route param named param, and the user's global permissions count too (access.In). A missing param or a scope
// the user has no role in only has the global permissions. See requireAccess.
func (m *AuthenticationsMiddleware) RequireScopedPermission(scopeType, param string, permissions ...string) echo.MiddlewareFunc {
	return m.requireAccess(func(access *models.UserAccess, c echo.Context) bool {
		return access.In(scopeType, c.Param(param)).HasAll(permissions...)
	})
}

// RequireAnyScopedPermission requires the user to hold at least one of the permissions inside a scope. See
// RequireScopedPermission.
func (m *AuthenticationsMiddleware) RequireAnyScopedPermission(scopeType, param string, permissions ...string) echo.MiddlewareFunc {
	return m.requireAccess(func(access *models.UserAccess, c echo.Context) bool {
		return access.In(scopeType, c.Param(param)).HasAny(permissions...)
	})
}
