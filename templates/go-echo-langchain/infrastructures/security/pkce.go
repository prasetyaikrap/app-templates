package security

import (
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
)

// VerifyPKCES256 reports whether challenge equals BASE64URL(SHA256(verifier)) (RFC 7636, method S256).
// The verifier must be 43-128 characters from the unreserved set [A-Za-z0-9-._~]
func VerifyPKCES256(verifier, challenge string) bool {
	if len(verifier) < pkceVerifierMinLength || len(verifier) > pkceVerifierMaxLength {
		return false
	}
	for i := 0; i < len(verifier); i++ {
		if !isPKCEUnreserved(verifier[i]) {
			return false
		}
	}

	sum := sha256.Sum256([]byte(verifier))
	expected := base64.RawURLEncoding.EncodeToString(sum[:])

	return subtle.ConstantTimeCompare([]byte(expected), []byte(challenge)) == 1
}

func isPKCEUnreserved(c byte) bool {
	return (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') ||
		c == '-' || c == '.' || c == '_' || c == '~'
}
