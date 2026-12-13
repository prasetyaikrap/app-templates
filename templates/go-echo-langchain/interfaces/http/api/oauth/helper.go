package oauth

import (
	"errors"
	"go-serviceboilerplate/commons/models"
	"net/http"

	"github.com/labstack/echo/v4"
)

func clientMeta(c echo.Context) models.OAuthClientMeta {
	return models.OAuthClientMeta{IP: c.RealIP(), UserAgent: c.Request().UserAgent()}
}

// writeError answers with an RFC 6749 §5.2 error body. A 401 carries the Basic challenge. Anything that is not an
// *models.OAuthError is logged and answered as server_error without details.
func (h *OAuthHandler) writeError(c echo.Context, err error) error {
	var oauthErr *models.OAuthError
	if !errors.As(err, &oauthErr) {
		h.configs.Logger.ErrorContext(c.Request().Context(), "OAuth request failed", "error", err)
		oauthErr = models.NewOAuthError(models.OAuthErrorServerError, "", http.StatusInternalServerError)
	}

	if oauthErr.Status == http.StatusUnauthorized {
		c.Response().Header().Set(echo.HeaderWWWAuthenticate, basicChallenge)
	}

	return c.JSON(oauthErr.Status, models.OAuthErrorResponse{Error: oauthErr.Code, ErrorDescription: oauthErr.Description})
}
