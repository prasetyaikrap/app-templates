package oauth

import (
	"errors"
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/commons/utils"
	"net/http"

	"github.com/labstack/echo/v4"
)

func clientMeta(c echo.Context) models.OAuthClientMeta {
	return models.OAuthClientMeta{IP: c.RealIP(), UserAgent: c.Request().UserAgent()}
}

// writeAuthorizeError answers with the standard error response. An *models.OAuthError keeps its HTTP status, uses its description
// as the message and exposes its RFC 6749 error code as error.data.error. A 401 carries the Basic challenge. Anything
// else goes to utils.ErrorResponse, which logs it and answers a generic 500.
func (h *OAuthHandler) writeAuthorizeError(c echo.Context, err error) error {
	var oauthErr *models.OAuthError
	if !errors.As(err, &oauthErr) {
		return utils.ErrorResponse(c, err)
	}

	exception := &utils.Exceptions{
		Type:        utils.ClientError,
		Code:        oauthErr.Status,
		Err:         errors.New(oauthErr.Description),
		ErrorObject: map[string]string{"error": oauthErr.Code},
	}
	if oauthErr.Status == http.StatusUnauthorized {
		c.Response().Header().Set(echo.HeaderWWWAuthenticate, basicChallenge)
		exception.Type = utils.AuthenticationError
	}

	return utils.ErrorResponse(c, exception)
}

// writeTokenError answers with an RFC 6749 §5.2 error body plus the standard code and message members. A 401 carries
// the Basic challenge. Anything that is not an *models.OAuthError is logged and answered as server_error without details.
func (h *OAuthHandler) writeTokenError(c echo.Context, err error) error {
	var oauthErr *models.OAuthError
	if !errors.As(err, &oauthErr) {
		h.configs.Logger.ErrorContext(c.Request().Context(), "OAuth request failed", "error", err)
		oauthErr = models.NewOAuthError(models.OAuthErrorServerError, "", http.StatusInternalServerError)
	}

	if oauthErr.Status == http.StatusUnauthorized {
		c.Response().Header().Set(echo.HeaderWWWAuthenticate, basicChallenge)
	}

	return c.JSON(oauthErr.Status, models.OAuthErrorResponse{
		Code:             oauthErr.Status,
		Message:          http.StatusText(oauthErr.Status),
		Error:            oauthErr.Code,
		ErrorDescription: oauthErr.Description,
	})
}
