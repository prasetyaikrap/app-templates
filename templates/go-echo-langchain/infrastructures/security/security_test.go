package security

import (
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/infrastructures/configurations"
	"strings"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

const (
	testSecret   = "0123456789abcdef0123456789abcdef"
	testIssuer   = "test-issuer"
	testAudience = "test-audience"
)

func testConfigs() *configurations.Configs {
	return &configurations.Configs{
		Envs: &models.ENVConfig{Auth: models.AuthConfig{
			JWTSecret: testSecret, Issuer: testIssuer, Audience: testAudience, AccessTokenTTL: 10 * time.Minute, BcryptCost: 10,
		}},
		Logger: configurations.NewSlogLogger(),
	}
}

func TestRandomTokenAndHash(t *testing.T) {
	a, err := RandomToken(32)
	if err != nil {
		t.Fatal(err)
	}
	b, _ := RandomToken(32)

	if a == b {
		t.Error("two random tokens must differ")
	}
	if len(a) != 43 || strings.ContainsAny(a, "+/=") {
		t.Errorf("32 bytes should be 43 base64url chars without padding, got %q", a)
	}
	if h := HashToken("abc"); h != "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad" {
		t.Errorf("HashToken(abc) = %s", h)
	}
}

func TestVerifyPKCES256(t *testing.T) {
	// RFC 7636 appendix B
	const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
	const challenge = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"

	sum := sha256.Sum256([]byte("v"))
	otherChallenge := base64.RawURLEncoding.EncodeToString(sum[:])

	tests := []struct {
		name, verifier, challenge string
		want                      bool
	}{
		{"RFC 7636 vector", verifier, challenge, true},
		{"wrong verifier", strings.Repeat("a", 43), challenge, false},
		{"wrong challenge", verifier, otherChallenge, false},
		{"empty challenge", verifier, "", false},
		{"verifier too short", verifier[:42], challenge, false},
		{"verifier too long", strings.Repeat("a", 129), challenge, false},
		{"invalid character", verifier[:42] + "+", challenge, false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := VerifyPKCES256(tt.verifier, tt.challenge); got != tt.want {
				t.Errorf("got %v, want %v", got, tt.want)
			}
		})
	}

	// the length limits themselves are valid verifiers
	for _, n := range []int{43, 128} {
		v := strings.Repeat("a", n)
		sum := sha256.Sum256([]byte(v))
		if !VerifyPKCES256(v, base64.RawURLEncoding.EncodeToString(sum[:])) {
			t.Errorf("%d-char verifier should be accepted", n)
		}
	}
}

func TestValidatePasswordPolicy(t *testing.T) {
	tests := []struct {
		name, password string
		wantErr        error
	}{
		{"7 chars", "1234567", models.ErrPasswordTooShort},
		{"8 chars", "12345678", nil},
		{"8 unicode chars", "pässwörd", nil},
		{"spaces allowed", "a b c d e", nil},
		{"no symbol or digit needed", "onlyletters", nil},
		{"72 bytes", strings.Repeat("a", 72), nil},
		{"73 bytes", strings.Repeat("a", 73), models.ErrPasswordTooLong},
		{"72 bytes of unicode", strings.Repeat("é", 36), nil},
		{"74 bytes of unicode", strings.Repeat("é", 37), models.ErrPasswordTooLong},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if err := ValidatePasswordPolicy(tt.password); !errors.Is(err, tt.wantErr) {
				t.Errorf("got %v, want %v", err, tt.wantErr)
			}
		})
	}
}

func TestPasswordHashAndCompare(t *testing.T) {
	p := NewPasswordHashSecurity(testConfigs())

	hash, err := p.Hash("correct horse")
	if err != nil {
		t.Fatal(err)
	}

	if err := p.Compare(hash, "correct horse"); err != nil {
		t.Errorf("right password rejected: %v", err)
	}
	err = p.Compare(hash, "wrong horse")
	if err == nil || !IsMismatch(err) {
		t.Errorf("wrong password should be a mismatch, got %v", err)
	}
}

func signRaw(t *testing.T, method jwt.SigningMethod, key any, header map[string]any, claims jwt.Claims) string {
	t.Helper()
	token := jwt.NewWithClaims(method, claims)
	for k, v := range header {
		token.Header[k] = v
	}
	signed, err := token.SignedString(key)
	if err != nil {
		t.Fatal(err)
	}
	return signed
}

func validClaims() *models.AccessTokenClaims {
	now := time.Now()
	return &models.AccessTokenClaims{
		RegisteredClaims: jwt.RegisteredClaims{
			Issuer: testIssuer, Audience: jwt.ClaimStrings{testAudience}, Subject: "user-1", ID: "jti",
			IssuedAt: jwt.NewNumericDate(now), NotBefore: jwt.NewNumericDate(now), ExpiresAt: jwt.NewNumericDate(now.Add(time.Minute)),
		},
		ClientID: "web", SessionID: "sid-1", Scope: "",
	}
}

func TestIssueAndVerifyUserToken(t *testing.T) {
	tm := NewTokenManagerSecurity(testConfigs())

	token, expiresIn, err := tm.IssueUserAccessToken(models.UserTokenInput{UserID: "u1", ClientID: "web", SessionID: "s1", Scope: "profile", EmailVerified: true})
	if err != nil {
		t.Fatal(err)
	}
	if expiresIn != 10*time.Minute {
		t.Errorf("expiresIn = %v", expiresIn)
	}

	claims, err := tm.VerifyAccessToken(token)
	if err != nil {
		t.Fatalf("valid token rejected: %v", err)
	}
	if claims.Subject != "u1" || claims.ClientID != "web" || claims.SessionID != "s1" || claims.Scope != "profile" {
		t.Errorf("unexpected claims: %+v", claims)
	}
	if claims.EmailVerified == nil || !*claims.EmailVerified {
		t.Error("email_verified should be true")
	}
	if claims.IsService() {
		t.Error("user token must not be a service token")
	}
	if claims.ID == "" || claims.IssuedAt == nil || claims.NotBefore == nil || claims.ExpiresAt == nil {
		t.Errorf("jti, iat, nbf and exp are required: %+v", claims.RegisteredClaims)
	}

	parsed, _, _ := jwt.NewParser().ParseUnverified(token, &models.AccessTokenClaims{})
	if parsed.Header["typ"] != "at+jwt" || parsed.Header["alg"] != "HS256" {
		t.Errorf("unexpected header: %v", parsed.Header)
	}
}

func TestIssueAndVerifyServiceToken(t *testing.T) {
	tm := NewTokenManagerSecurity(testConfigs())

	token, _, err := tm.IssueServiceAccessToken("billing-service", []string{"users:read", "users:write"})
	if err != nil {
		t.Fatal(err)
	}

	claims, err := tm.VerifyAccessToken(token)
	if err != nil {
		t.Fatalf("valid service token rejected: %v", err)
	}
	if !claims.IsService() || claims.Subject != "billing-service" || claims.ClientID != "billing-service" || claims.Scope != "users:read users:write" {
		t.Errorf("unexpected claims: %+v", claims)
	}
	if claims.EmailVerified != nil {
		t.Error("service token must not carry email_verified")
	}
}

func TestVerifyAccessTokenRejects(t *testing.T) {
	tm := NewTokenManagerSecurity(testConfigs())
	atJWT := map[string]any{"typ": "at+jwt"}
	secret := []byte(testSecret)

	mutated := func(mutate func(*models.AccessTokenClaims)) *models.AccessTokenClaims {
		c := validClaims()
		mutate(c)
		return c
	}

	rsaToken := func() string {
		// an RS256 header with garbage signature: rejected by the algorithm allow-list before the signature is looked at
		return "eyJhbGciOiJSUzI1NiIsInR5cCI6ImF0K2p3dCJ9.e30.c2ln"
	}

	tests := []struct{ name, token string }{
		{"alg none", signRaw(t, jwt.SigningMethodNone, jwt.UnsafeAllowNoneSignatureType, atJWT, validClaims())},
		{"alg HS512", signRaw(t, jwt.SigningMethodHS512, secret, atJWT, validClaims())},
		{"alg RS256", rsaToken()},
		{"missing typ", signRaw(t, jwt.SigningMethodHS256, secret, map[string]any{"typ": nil}, validClaims())},
		{"wrong typ", signRaw(t, jwt.SigningMethodHS256, secret, map[string]any{"typ": "JWT"}, validClaims())},
		{"wrong issuer", signRaw(t, jwt.SigningMethodHS256, secret, atJWT, mutated(func(c *models.AccessTokenClaims) { c.Issuer = "other" }))},
		{"wrong audience", signRaw(t, jwt.SigningMethodHS256, secret, atJWT, mutated(func(c *models.AccessTokenClaims) { c.Audience = jwt.ClaimStrings{"other"} }))},
		{"missing audience", signRaw(t, jwt.SigningMethodHS256, secret, atJWT, mutated(func(c *models.AccessTokenClaims) { c.Audience = nil }))},
		{"missing exp", signRaw(t, jwt.SigningMethodHS256, secret, atJWT, mutated(func(c *models.AccessTokenClaims) { c.ExpiresAt = nil }))},
		{"expired beyond leeway", signRaw(t, jwt.SigningMethodHS256, secret, atJWT, mutated(func(c *models.AccessTokenClaims) {
			c.ExpiresAt = jwt.NewNumericDate(time.Now().Add(-time.Minute))
		}))},
		{"not yet valid", signRaw(t, jwt.SigningMethodHS256, secret, atJWT, mutated(func(c *models.AccessTokenClaims) {
			c.NotBefore = jwt.NewNumericDate(time.Now().Add(time.Hour))
		}))},
		{"wrong secret", signRaw(t, jwt.SigningMethodHS256, []byte("another-secret-another-secret-123"), atJWT, validClaims())},
		{"missing subject", signRaw(t, jwt.SigningMethodHS256, secret, atJWT, mutated(func(c *models.AccessTokenClaims) { c.Subject = "" }))},
		{"missing client_id", signRaw(t, jwt.SigningMethodHS256, secret, atJWT, mutated(func(c *models.AccessTokenClaims) { c.ClientID = "" }))},
		{"not a jwt", "not-a-token"},
		{"empty", ""},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := tm.VerifyAccessToken(tt.token)
			if !errors.Is(err, models.ErrInvalidAccessToken) {
				t.Errorf("want ErrInvalidAccessToken, got %v", err)
			}
		})
	}
}

func TestVerifyAccessTokenAcceptsExpiryWithinLeeway(t *testing.T) {
	tm := NewTokenManagerSecurity(testConfigs())

	claims := validClaims()
	claims.ExpiresAt = jwt.NewNumericDate(time.Now().Add(-10 * time.Second))
	token := signRaw(t, jwt.SigningMethodHS256, []byte(testSecret), map[string]any{"typ": "at+jwt"}, claims)

	if _, err := tm.VerifyAccessToken(token); err != nil {
		t.Errorf("token expired 10 s ago is inside the 30 s leeway: %v", err)
	}
}
