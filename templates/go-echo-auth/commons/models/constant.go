package models

import (
	"errors"
)

var (
	XClientVersionHeader = "X-Client-Version"
	XProxyByHeader = "X-Proxy-By"
	XServiceNameHeader = "X-Service-Name"
	AuthorizationHeader = "Authorization"
	// HealthLivenessPath reports whether the process is alive (Kubernetes livenessProbe). It checks no dependencies
	HealthLivenessPath = "/healthz"
	// HealthReadinessPath reports whether the service can serve traffic (Kubernetes readinessProbe). It checks dependencies
	HealthReadinessPath = "/readyz"

	// RequestTimeoutSkipPaths are route paths without the REQUEST_TIMEOUT deadline, e.g. SSE streams or long
	// downloads that can run longer than the timeout. Use the route pattern, such as "/v1/events/:id/stream"
	RequestTimeoutSkipPaths = []string{}

	// XRequestIDHeader carries the request ID across services (HTTP) and through message brokers (message header)
	XRequestIDHeader = "X-Request-Id"
)

// ContextKey is the type for values stored in a context.Context. A dedicated type prevents collisions with keys from other packages
type ContextKey string

const (
	// ContextKeyRequestID holds the request ID (X-Request-Id), or the message ID for broker messages. Added to every log line
	ContextKeyRequestID ContextKey = "request_id"
	// ContextKeyAccessTokenClaims holds the verified *AccessTokenClaims of the caller
	ContextKeyAccessTokenClaims ContextKey = "access_token_claims"
	// ContextKeyPermissionSet holds the caller's PermissionSet, loaded once per request by the permission middlewares
	ContextKeyPermissionSet ContextKey = "permission_set"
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

var ErrTooManyRequests = errors.New("too many requests, try again later")
