package oauth

import (
	"github.com/labstack/echo/v4"
)

// RegisterRoutes registers /oauth/authorize, /oauth/token and /oauth/revoke. rateLimit is applied to authorize and token. The group should use the no_store middleware.
func (h *OAuthHandler) RegisterRoutes(g *echo.Group, rateLimit echo.MiddlewareFunc) {
	g.POST("/authorize", h.Authorize, rateLimit)
	g.POST("/token", h.Token, rateLimit)
	g.POST("/revoke", h.Revoke)
}
