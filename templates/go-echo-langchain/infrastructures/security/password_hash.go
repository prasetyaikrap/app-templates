package security

import (
	"errors"
	"fmt"
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/infrastructures/configurations"
	"unicode/utf8"

	"golang.org/x/crypto/bcrypt"
)

type PasswordHashSecurity struct {
	cost      int
	dummyHash string
}

// NewPasswordHashSecurity uses the bcrypt cost from BCRYPT_COST
func NewPasswordHashSecurity(configs *configurations.Configs) *PasswordHashSecurity {
	cost := configs.Envs.Auth.BcryptCost
	dummy, _ := bcrypt.GenerateFromPassword([]byte("dummy-password-for-timing"), cost)

	return &PasswordHashSecurity{cost: cost, dummyHash: string(dummy)}
}

// DummyCompare spends the same time as Compare without any account. Call it when the user does not exist, so a
// login for an unknown email takes as long as one with a wrong password.
func (p *PasswordHashSecurity) DummyCompare(password string) {
	_ = bcrypt.CompareHashAndPassword([]byte(p.dummyHash), []byte(password))
}

func (p *PasswordHashSecurity) Hash(password string) (string, error) {
	hash, err := bcrypt.GenerateFromPassword([]byte(password), p.cost)
	if err != nil {
		return "", fmt.Errorf("password hash: %w", err)
	}

	return string(hash), nil
}

// Compare returns nil when password matches hash, bcrypt.ErrMismatchedHashAndPassword when it does not
func (p *PasswordHashSecurity) Compare(hash, password string) error {
	return bcrypt.CompareHashAndPassword([]byte(hash), []byte(password))
}

// IsMismatch reports whether err from Compare means a wrong password (not a broken hash)
func IsMismatch(err error) bool {
	return errors.Is(err, bcrypt.ErrMismatchedHashAndPassword)
}

// ValidatePasswordPolicy follows NIST SP 800-63B: at least 8 characters, at most 72 bytes (bcrypt limit),
// any characters including spaces and unicode, no forced symbols or digits
func ValidatePasswordPolicy(password string) error {
	if utf8.RuneCountInString(password) < models.PasswordMinLength {
		return models.ErrPasswordTooShort
	}
	if len(password) > models.PasswordMaxBytes {
		return models.ErrPasswordTooLong
	}

	return nil
}
