package ip_extractor

import (
	"go-serviceboilerplate/infrastructures/configurations"

	"github.com/labstack/echo/v4"
)

// NewIPExtractor returns the Echo IPExtractor for the client IP, built from TRUSTED_PROXIES. With no trusted proxy it
// is the address of the TCP peer and every X-Forwarded-For header is ignored, so a client cannot choose its own IP.
// With trusted proxies (CIDRs or single IPs) X-Forwarded-For is read from the right, skipping the trusted proxies
// only; the header sent by any other peer is ignored. It stops the startup when an entry is not a CIDR or an IP.
func NewIPExtractor(configs *configurations.Configs) echo.IPExtractor {
	extractor, err := buildIPExtractor(configs.Envs.Application.TrustedProxies)
	if err != nil {
		configs.Logger.Fatal("Invalid TRUSTED_PROXIES", "error", err)
	}

	return extractor
}
