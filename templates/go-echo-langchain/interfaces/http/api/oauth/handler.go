package oauth

import (
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/commons/utils"
	"go-serviceboilerplate/infrastructures/configurations"
	"net/http"

	"github.com/labstack/echo/v4"

	usecaseOAuth "go-serviceboilerplate/applications/usecases/oauth"
)

type OAuthHandler struct {
	configs      *configurations.Configs
	oauthUsecase *usecaseOAuth.OAuthUsecase
}

func NewOAuthHandler(configs *configurations.Configs, oauthUsecase *usecaseOAuth.OAuthUsecase) *OAuthHandler {
	return &OAuthHandler{configs, oauthUsecase}
}

// Authorize godoc
// @Summary Log in and get an authorization code
// @Description Checks the user's email and password and returns a 60 second authorization code bound to the PKCE code_challenge. Exchange it at /oauth/token. Errors use the standard error body with the RFC 6749 code in error.data.error.
// @Tags OAuth
// @Accept json
// @Produce json
// @Param request body models.OAuthAuthorizeRequest true "Login with PKCE challenge"
// @Success 200 {object} utils.SuccessResponseConfig{data=models.OAuthAuthorizeResponse}
// @Failure 400 {object} utils.ErrorResponseConfig
// @Failure 429 {object} utils.ErrorResponseConfig
// @Router /oauth/authorize [post]
func (h *OAuthHandler) Authorize(c echo.Context) error {
	var req models.OAuthAuthorizeRequest
	if err := c.Bind(&req); err != nil {
		return h.writeAuthorizeError(c, models.NewOAuthError(models.OAuthErrorInvalidRequest, "the request body could not be read", http.StatusBadRequest))
	}

	response, err := h.oauthUsecase.Authorize(c.Request().Context(), req, clientMeta(c))
	if err != nil {
		return h.writeAuthorizeError(c, err)
	}

	return utils.SuccessResponse(c, utils.SuccessResponseConfig{
		Code:    http.StatusOK,
		Message: "Authorization code issued",
		Data:    response,
	})
}

// Token godoc
// @Summary Get tokens
// @Description Form-encoded. grant_type=authorization_code (code, code_verifier, client_id), refresh_token (refresh_token, client_id) or client_credentials (HTTP Basic client authentication, optional scope). Returns an RFC 6749 body (token fields at the top level, plus code and message) with an access token and, except for client_credentials, a rotated refresh token.
// @Tags OAuth
// @Accept x-www-form-urlencoded
// @Produce json
// @Param grant_type formData string true "authorization_code, refresh_token or client_credentials"
// @Param client_id formData string false "Client ID (authorization_code, refresh_token)"
// @Param code formData string false "Authorization code"
// @Param code_verifier formData string false "PKCE code verifier"
// @Param refresh_token formData string false "Refresh token"
// @Param scope formData string false "Space separated scopes (client_credentials)"
// @Success 200 {object} models.TokenResponse
// @Failure 400 {object} models.OAuthErrorResponse
// @Failure 401 {object} models.OAuthErrorResponse
// @Failure 429 {object} utils.ErrorResponseConfig
// @Router /oauth/token [post]
func (h *OAuthHandler) Token(c echo.Context) error {
	req := models.OAuthTokenRequest{
		GrantType:    c.FormValue("grant_type"),
		Code:         c.FormValue("code"),
		CodeVerifier: c.FormValue("code_verifier"),
		ClientID:     c.FormValue("client_id"),
		RefreshToken: c.FormValue("refresh_token"),
		Scope:        c.FormValue("scope"),
	}
	req.BasicClientID, req.BasicClientSecret, req.HasBasicAuth = c.Request().BasicAuth()

	response, err := h.oauthUsecase.Token(c.Request().Context(), req, clientMeta(c))
	if err != nil {
		return h.writeTokenError(c, err)
	}

	return utils.SuccessResponseFlat(c, utils.SuccessResponseConfig{
		Code:    http.StatusOK,
		Message: "Token issued",
		Data:    response,
	})
}

// Revoke godoc
// @Summary Revoke a refresh token
// @Description Form-encoded. Always answers 200 (RFC 7009), whether or not the token existed.
// @Tags OAuth
// @Accept x-www-form-urlencoded
// @Param token formData string true "Refresh token"
// @Param token_type_hint formData string false "refresh_token"
// @Param client_id formData string true "Client ID"
// @Success 200
// @Router /oauth/revoke [post]
func (h *OAuthHandler) Revoke(c echo.Context) error {
	h.oauthUsecase.Revoke(c.Request().Context(), models.OAuthRevokeRequest{
		Token:         c.FormValue("token"),
		TokenTypeHint: c.FormValue("token_type_hint"),
		ClientID:      c.FormValue("client_id"),
	})

	return utils.SuccessResponse(c, utils.SuccessResponseConfig{
		Code:    http.StatusOK,
		Message: "Token revoked",
	})
}
