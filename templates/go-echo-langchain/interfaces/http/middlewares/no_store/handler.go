package no_store

import (
	"github.com/labstack/echo/v4"
)

// NewNoStoreMiddleware marks every response as not cacheable (Cache-Control: no-store, Pragma: no-cache), as RFC 6749
// section 5.1 requires for responses that carry tokens.
func NewNoStoreMiddleware() echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c echo.Context) error {
			c.Response().Header().Set(echo.HeaderCacheControl, "no-store")
			c.Response().Header().Set("Pragma", "no-cache")

			return next(c)
		}
	}
}
