package authentications

import (
	"errors"
	"fmt"
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/commons/utils"
	"strings"

	"github.com/labstack/echo/v4"
)

// unauthorized answers 401 with the RFC 6750 WWW-Authenticate challenge. errorCode is empty when the request carried
// no credentials, as the RFC says the challenge should then have no error attribute.
func unauthorized(c echo.Context, errorCode string, err error) error {
	challenge := "Bearer"
	if errorCode != "" {
		challenge = fmt.Sprintf(`Bearer error="%s"`, errorCode)
	}
	c.Response().Header().Set(echo.HeaderWWWAuthenticate, challenge)

	return utils.NewAuthenticationError(err)
}

func forbidden(err error) error {
	return utils.NewAuthorizationError(err)
}

func insufficientScope(c echo.Context, err error) error {
	c.Response().Header().Set(echo.HeaderWWWAuthenticate, `Bearer error="insufficient_scope"`)

	return forbidden(err)
}

func bearerToken(header string) (string, bool) {
	if len(header) <= len(bearerPrefix) || !strings.EqualFold(header[:len(bearerPrefix)], bearerPrefix) {
		return "", false
	}

	token := strings.TrimSpace(header[len(bearerPrefix):])
	return token, token != ""
}

func userClaims(c echo.Context) (*models.AccessTokenClaims, error) {
	claims, ok := utils.AccessTokenClaimsFromContext(c.Request().Context())
	if !ok {
		return nil, unauthorized(c, "", models.ErrAuthenticationRequired)
	}
	if claims.IsService() {
		return nil, forbidden(models.ErrServiceTokenNotAllowed)
	}

	return claims, nil
}

// requireAccess loads the user's access (global and scoped permissions) from the database (never from the token) the
// first time a permission middleware runs in a request, keeps it in the request ctx for the next middlewares and the
// use cases, and answers 403 when check fails or the user is suspended. It implies RequireUser.
func (m *AuthenticationsMiddleware) requireAccess(check func(*models.UserAccess, echo.Context) bool) echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c echo.Context) error {
			claims, err := userClaims(c)
			if err != nil {
				return err
			}

			ctx := c.Request().Context()
			access, loaded := utils.UserAccessFromContext(ctx)
			if !loaded {
				access, err = m.access.GetUserAccess(ctx, claims.Subject)
				if err != nil {
					if errors.Is(err, models.ErrUserNotFound) {
						return unauthorized(c, "invalid_token", models.ErrAccessTokenRejected)
					}

					return err
				}
				if access.Suspended {
					return insufficientScope(c, models.ErrAccountSuspended)
				}

				utils.SetRequestContext(c, utils.WithUserAccess(ctx, access))
			}

			if !check(access, c) {
				return insufficientScope(c, models.ErrPermissionDenied)
			}

			return next(c)
		}
	}
}
