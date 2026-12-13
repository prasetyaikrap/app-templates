package utils_test

import (
	"go-serviceboilerplate/commons/models"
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

func TestAccessTokenClaimsFromContext(t *testing.T) {
	ctx := utils.WithAccessTokenClaims(context.Background(), &models.AccessTokenClaims{SessionID: "session-1"})

	got, ok := utils.AccessTokenClaimsFromContext(ctx)
	if !ok || got.SessionID != "session-1" {
		t.Errorf("got (%+v, %v), want session-1", got, ok)
	}

	if _, ok := utils.AccessTokenClaimsFromContext(context.Background()); ok {
		t.Error("empty context: ok should be false")
	}
	if _, ok := utils.AccessTokenClaimsFromContext(utils.WithAccessTokenClaims(context.Background(), nil)); ok {
		t.Error("nil claims: ok should be false")
	}
}
