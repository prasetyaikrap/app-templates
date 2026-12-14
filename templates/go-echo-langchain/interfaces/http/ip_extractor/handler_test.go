package ip_extractor_test

import (
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/infrastructures/configurations"
	"go-serviceboilerplate/interfaces/http/ip_extractor"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/labstack/echo/v4"
)

func clientIP(t *testing.T, trusted []string, remoteAddr, forwardedFor string) string {
	t.Helper()

	e := echo.New()
	configs := &configurations.Configs{
		Envs:   &models.ENVConfig{Application: models.ApplicationConfig{TrustedProxies: trusted}},
		Logger: configurations.NewSlogLogger(),
	}
	e.IPExtractor = ip_extractor.NewIPExtractor(configs)

	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.RemoteAddr = remoteAddr
	if forwardedFor != "" {
		req.Header.Set(echo.HeaderXForwardedFor, forwardedFor)
	}

	return e.NewContext(req, httptest.NewRecorder()).RealIP()
}

func TestSpoofedForwardedForFromAnUntrustedPeerIsIgnored(t *testing.T) {
	for name, trusted := range map[string][]string{"no proxy configured": nil, "peer outside the trusted ranges": {"10.0.0.0/8"}} {
		t.Run(name, func(t *testing.T) {
			if got := clientIP(t, trusted, "203.0.113.9:4000", "1.2.3.4"); got != "203.0.113.9" {
				t.Errorf("ip = %s, want the peer 203.0.113.9", got)
			}
		})
	}
}

func TestForwardedForIsReadFromATrustedProxy(t *testing.T) {
	trusted := []string{"10.0.0.0/8", "192.0.2.1"}

	if got := clientIP(t, trusted, "10.1.2.3:4000", "198.51.100.7"); got != "198.51.100.7" {
		t.Errorf("CIDR proxy: ip = %s", got)
	}
	if got := clientIP(t, trusted, "192.0.2.1:4000", "198.51.100.7"); got != "198.51.100.7" {
		t.Errorf("single IP proxy: ip = %s", got)
	}
	if got := clientIP(t, trusted, "10.1.2.3:4000", "6.6.6.6, 198.51.100.7, 10.9.9.9"); got != "198.51.100.7" {
		t.Errorf("spoofed left entries must be skipped, got %s", got)
	}
	if got := clientIP(t, trusted, "127.0.0.1:4000", "198.51.100.7"); got != "127.0.0.1" {
		t.Errorf("loopback is not trusted unless listed, got %s", got)
	}
}
