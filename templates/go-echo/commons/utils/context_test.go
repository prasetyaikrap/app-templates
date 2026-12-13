package utils_test

import (
	"context"
	"testing"

	"go-serviceboilerplate/commons/utils"
)

func TestRequestIDFromContext(t *testing.T) {
	ctx := utils.WithRequestID(context.Background(), "req-1")

	if got := utils.RequestIDFromContext(ctx); got != "req-1" {
		t.Errorf("got %q, want req-1", got)
	}
	if got := utils.RequestIDFromContext(context.Background()); got != "" {
		t.Errorf("empty context: got %q, want empty", got)
	}
}
