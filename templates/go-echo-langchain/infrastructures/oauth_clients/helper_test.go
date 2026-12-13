package oauth_clients

import (
	"go-serviceboilerplate/commons/constants"
	"path/filepath"
	"slices"
	"strings"
	"testing"
)

const goodSecret = "0123456789abcdef0123456789abcdef"

func TestExampleFileIsValid(t *testing.T) {
	t.Setenv("BILLING_SERVICE_SECRET", goodSecret)

	registry, err := loadRegistryFile("../../files/oauth_clients.example.json", constants.PERMISSION_CATALOG)
	if err != nil {
		t.Fatalf("the shipped example must load: %v", err)
	}

	for _, id := range []string{"web", "ios", "admin", "billing-service"} {
		if _, ok := registry.Get(id); !ok {
			t.Errorf("client %s missing", id)
		}
	}
	if !slices.Contains(registry.AllowedOrigins(), "http://localhost:3000") || !slices.Contains(registry.AllowedOrigins(), "https://admin.example.com") {
		t.Errorf("origins = %v", registry.AllowedOrigins())
	}
}

func TestMissingFileSuggestsTheExample(t *testing.T) {
	_, err := loadRegistryFile(filepath.Join(t.TempDir(), "nope.json"), constants.PERMISSION_CATALOG)

	if err == nil || !strings.Contains(err.Error(), "oauth_clients.example.json") {
		t.Errorf("got %v", err)
	}
}
