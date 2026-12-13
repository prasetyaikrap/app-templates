package accounts

import (
	"github.com/labstack/echo/v4"
)

// RegisterRoutes registers /auth/* on the group. rateLimit is applied to register, verify-email/resend and
// password/forgot. authenticate and requireUser protect verify-email/resend and /auth/me/*.
func (h *AccountsHandler) RegisterRoutes(g *echo.Group, rateLimit, authenticate, requireUser echo.MiddlewareFunc) {
	g.POST("/register", h.Register, rateLimit)
	g.POST("/verify-email", h.VerifyEmail)
	g.POST("/verify-email/resend", h.ResendVerification, authenticate, requireUser, rateLimit)
	g.POST("/password/forgot", h.ForgotPassword, rateLimit)
	g.POST("/password/reset", h.ResetPassword)
	g.GET("/features", h.Features)

	g.GET("/me", h.GetMe, authenticate, requireUser)
	g.PUT("/me/password", h.ChangePassword, authenticate, requireUser)
	g.DELETE("/me/sessions", h.RevokeAllSessions, authenticate, requireUser)
}
