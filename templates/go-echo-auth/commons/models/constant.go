package models

import (
	"errors"
)

var (
	XClientIdHeader	= "X-Client-Id"
	XClientVersionHeader = "X-Client-Version"
	XServiceTokenHeader = "X-Service-Token"
	XRenewTokenHeader = "X-Renew-Token"
	XProxyByHeader = "X-Proxy-By"
	XServiceNameHeader = "X-Service-Name"
	XUserIdHeader = "X-User-Id"
	AuthorizationHeader = "Authorization"
	// HealthLivenessPath reports whether the process is alive (Kubernetes livenessProbe). It checks no dependencies
	HealthLivenessPath = "/healthz"
	// HealthReadinessPath reports whether the service can serve traffic (Kubernetes readinessProbe). It checks dependencies
	HealthReadinessPath = "/readyz"

	// ClientVerificationSkipPaths are route paths that do not require the X-Client-Id header (e.g. probes from Kubernetes).
	// Add "/swagger/*" here to open the Swagger UI in a browser
	ClientVerificationSkipPaths = []string{HealthLivenessPath, HealthReadinessPath}

	// RequestTimeoutSkipPaths are route paths without the REQUEST_TIMEOUT deadline, e.g. SSE streams or long
	// downloads that can run longer than the timeout. Use the route pattern, such as "/v1/events/:id/stream"
	RequestTimeoutSkipPaths = []string{}

	// XRequestIDHeader carries the request ID across services (HTTP) and through message brokers (message header)
	XRequestIDHeader = "X-Request-Id"

	// ContextUserClaim is the echo.Context key for token claims (c.Get). Below the HTTP layer use utils.AccessTokenClaimsFromContext instead
	ContextUserClaim = "user_claim"
)

// ContextKey is the type for values stored in a context.Context. A dedicated type prevents collisions with keys from other packages
type ContextKey string

const (
	// ContextKeyRequestID holds the request ID (X-Request-Id), or the message ID for broker messages. Added to every log line
	ContextKeyRequestID ContextKey = "request_id"
	// ContextKeyAccessTokenClaims holds the verified *AccessTokenClaims of the caller
	ContextKeyAccessTokenClaims ContextKey = "access_token_claims"
	// ContextKeyRefreshTokenClaims holds the verified *RefreshTokenClaims when the request renews a token
	ContextKeyRefreshTokenClaims ContextKey = "refresh_token_claims"
)

const (
	OpEqual               = "equal"
	OpNotEqual			  = "not-equal"
	OpIlike               = "ilike"
	OpLike                = "like"
	OpStartsWith          = "starts-with"
	OpEndsWith            = "ends-with"
	OpSliceIn             = "slice-in"
	OpSliceNotIn          = "slice-not-in"
	OpGreaterThan          = "greater-than"
	OpGreaterThanOrEqualTo = "greater-than-or-equal-to"
	OpLessThan            = "less-than"
	OpLessThanOrEqualTo   = "less-than-or-equal-to"
	OpBetween             = "between"
	OpNotBetween          = "not-between"
	OpIsNull			  = "is-null"
	OpIsNotNull			  = "is-not-null"
	OpNullConditional	  = "null-conditional"
	OpBoolean			  = "boolean"
	OpOr				  = "or"
)

var (
	// ErrCacheMiss is returned by cache getters when the key does not exist or has expired
	ErrCacheMiss = errors.New("cache miss")

	// ErrMessageBrokerClosed is returned when publishing or subscribing on a message broker connection that has been closed
	ErrMessageBrokerClosed = errors.New("message broker connection closed")
)