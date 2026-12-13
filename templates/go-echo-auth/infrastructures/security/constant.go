package security

import "time"

const (
	accessTokenType       = "at+jwt"
	accessTokenLeeway     = 30 * time.Second
	pkceVerifierMinLength = 43
	pkceVerifierMaxLength = 128
)
