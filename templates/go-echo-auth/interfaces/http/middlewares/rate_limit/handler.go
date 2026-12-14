package rate_limit

import (
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/commons/utils"
	"go-serviceboilerplate/infrastructures/configurations"
	"math"
	"net/http"
	"strconv"

	"github.com/labstack/echo/v4"
	"github.com/labstack/echo/v4/middleware"
	"golang.org/x/time/rate"
)

// NewRateLimitMiddleware limits each client IP to AUTH_RATE_LIMIT_PER_MINUTE requests a minute with a burst of
// AUTH_RATE_LIMIT_BURST, answering 429 with a Retry-After header beyond that. The counters live in memory, so the
// limit is per instance. A limit of 0 disables it. The IP is c.RealIP(), which follows Echo's IPExtractor set in
// main.go: the TCP peer, or the client behind the proxies listed in TRUSTED_PROXIES. X-Forwarded-For from any other
// peer is ignored, so a client cannot dodge the limit by spoofing it.
func NewRateLimitMiddleware(configs *configurations.Configs) echo.MiddlewareFunc {
	config := configs.Envs.RateLimit
	if config.PerMinute <= 0 {
		return func(next echo.HandlerFunc) echo.HandlerFunc { return next }
	}

	burst := max(config.Burst, 1)
	retryAfter := strconv.Itoa(int(math.Ceil(60 / float64(config.PerMinute))))
	store := middleware.NewRateLimiterMemoryStoreWithConfig(middleware.RateLimiterMemoryStoreConfig{
		Rate:      rate.Limit(float64(config.PerMinute) / 60),
		Burst:     burst,
		ExpiresIn: storeExpiry,
	})

	return middleware.RateLimiterWithConfig(middleware.RateLimiterConfig{
		Store: store,
		IdentifierExtractor: func(c echo.Context) (string, error) {
			return c.RealIP(), nil
		},
		DenyHandler: func(c echo.Context, _ string, _ error) error {
			c.Response().Header().Set(echo.HeaderRetryAfter, retryAfter)

			return utils.NewClientError(models.ErrTooManyRequests).SetCode(http.StatusTooManyRequests)
		},
		ErrorHandler: func(c echo.Context, err error) error {
			return utils.NewInvariantError(err).SetCode(http.StatusInternalServerError)
		},
	})
}
