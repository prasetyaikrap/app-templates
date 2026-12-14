package utils

import (
	"context"
	"go-serviceboilerplate/commons/models"

	"github.com/labstack/echo/v4"
)

// SetRequestContext replaces the context of the current HTTP request, so the next middlewares and the handler
// receive the new values through c.Request().Context()
func SetRequestContext(c echo.Context, ctx context.Context) {
	c.SetRequest(c.Request().WithContext(ctx))
}

func WithRequestID(ctx context.Context, requestID string) context.Context {
	return context.WithValue(ctx, models.ContextKeyRequestID, requestID)
}

// RequestIDFromContext returns the request ID, or "" when the context has none
func RequestIDFromContext(ctx context.Context) string {
	requestID, _ := ctx.Value(models.ContextKeyRequestID).(string)
	return requestID
}

func WithAccessTokenClaims(ctx context.Context, claims *models.AccessTokenClaims) context.Context {
	return context.WithValue(ctx, models.ContextKeyAccessTokenClaims, claims)
}

// AccessTokenClaimsFromContext returns the caller's verified access token claims. ok is false on unauthenticated routes
func AccessTokenClaimsFromContext(ctx context.Context) (*models.AccessTokenClaims, bool) {
	claims, ok := ctx.Value(models.ContextKeyAccessTokenClaims).(*models.AccessTokenClaims)
	return claims, ok && claims != nil
}

func WithUserAccess(ctx context.Context, access *models.UserAccess) context.Context {
	return context.WithValue(ctx, models.ContextKeyUserAccess, access)
}

// UserAccessFromContext returns the caller's global and scoped permissions, loaded by the permission middlewares.
// ok is false on routes that do not use them
func UserAccessFromContext(ctx context.Context) (*models.UserAccess, bool) {
	access, ok := ctx.Value(models.ContextKeyUserAccess).(*models.UserAccess)
	return access, ok && access != nil
}
