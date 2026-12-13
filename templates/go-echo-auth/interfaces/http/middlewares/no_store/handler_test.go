package no_store_test

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/labstack/echo/v4"

	noStoreMiddleware "go-serviceboilerplate/interfaces/http/middlewares/no_store"
)

func TestResponsesAreNotCacheable(t *testing.T) {
	e := echo.New()
	e.GET("/ok", func(c echo.Context) error { return c.String(http.StatusOK, "ok") }, noStoreMiddleware.NewNoStoreMiddleware())
	e.GET("/fail", func(c echo.Context) error { return echo.NewHTTPError(http.StatusBadRequest) }, noStoreMiddleware.NewNoStoreMiddleware())

	for _, path := range []string{"/ok", "/fail"} {
		rec := httptest.NewRecorder()
		e.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))

		if rec.Header().Get("Cache-Control") != "no-store" || rec.Header().Get("Pragma") != "no-cache" {
			t.Errorf("%s: Cache-Control %q Pragma %q", path, rec.Header().Get("Cache-Control"), rec.Header().Get("Pragma"))
		}
	}
}
