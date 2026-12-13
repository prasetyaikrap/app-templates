package rate_limit_test

import (
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/commons/utils"
	"go-serviceboilerplate/infrastructures/configurations"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/labstack/echo/v4"

	rateLimitMiddleware "go-serviceboilerplate/interfaces/http/middlewares/rate_limit"
)

func serve(t *testing.T, perMinute, burst int) func(ip string) *httptest.ResponseRecorder {
	t.Helper()

	configs := &configurations.Configs{Envs: &models.ENVConfig{RateLimit: models.RateLimitConfig{PerMinute: perMinute, Burst: burst}}, Logger: configurations.NewSlogLogger()}
	e := echo.New()
	e.HTTPErrorHandler = utils.HttpErrorHandler
	e.POST("/x", func(c echo.Context) error { return c.NoContent(http.StatusOK) }, rateLimitMiddleware.NewRateLimitMiddleware(configs))

	return func(ip string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(http.MethodPost, "/x", nil)
		req.RemoteAddr = ip + ":1234"
		rec := httptest.NewRecorder()
		e.ServeHTTP(rec, req)

		return rec
	}
}

func TestBurstPlusOneRequestGets429(t *testing.T) {
	request := serve(t, 10, 5)

	for i := 1; i <= 5; i++ {
		if rec := request("203.0.113.1"); rec.Code != http.StatusOK {
			t.Fatalf("request %d: status = %d, want 200", i, rec.Code)
		}
	}

	rec := request("203.0.113.1")
	if rec.Code != http.StatusTooManyRequests {
		t.Fatalf("the 6th request: status = %d, want 429", rec.Code)
	}
	if rec.Header().Get("Retry-After") != "6" {
		t.Errorf("Retry-After = %q, want 6 (60 s / 10 per minute)", rec.Header().Get("Retry-After"))
	}
}

func TestEachIPHasItsOwnLimit(t *testing.T) {
	request := serve(t, 10, 2)

	request("203.0.113.1")
	request("203.0.113.1")
	if rec := request("203.0.113.1"); rec.Code != http.StatusTooManyRequests {
		t.Fatalf("first IP: status = %d, want 429", rec.Code)
	}
	if rec := request("203.0.113.2"); rec.Code != http.StatusOK {
		t.Errorf("another IP must not be limited: status = %d", rec.Code)
	}
}

func TestZeroDisablesTheLimit(t *testing.T) {
	request := serve(t, 0, 0)

	for i := 0; i < 50; i++ {
		if rec := request("203.0.113.1"); rec.Code != http.StatusOK {
			t.Fatalf("request %d: status = %d, want 200", i, rec.Code)
		}
	}
}

func TestZeroBurstStillAllowsRequests(t *testing.T) {
	request := serve(t, 10, 0)

	if rec := request("203.0.113.1"); rec.Code != http.StatusOK {
		t.Errorf("status = %d, want 200", rec.Code)
	}
}
