package models

import (
	"errors"
	"fmt"
	"strings"
	"time"
)

var (
	ErrManagedByEnvironment     = errors.New("this account is managed by environment")
	ErrInvalidEmailToken        = errors.New("the link is invalid or has expired")
	ErrUnknownClient            = errors.New("unknown client_id")
	ErrNoResetPasswordURL       = errors.New("this client has no reset_password_url")
	ErrNoVerifyEmailURL         = errors.New("this client has no verify_email_url")
	ErrEmailAlreadyVerified     = errors.New("email is already verified")
	ErrCurrentPasswordIncorrect = errors.New("current password is incorrect")
	ErrEndpointForUsers         = errors.New("this endpoint is for users")
	ErrRequestUnreadable        = errors.New("the request could not be read")
)

const (
	PasswordMinLength = 8
	PasswordMaxBytes  = 72
)

var (
	ErrPasswordTooShort       = fmt.Errorf("password must be at least %d characters", PasswordMinLength)
	ErrPasswordTooLong        = fmt.Errorf("password must be at most %d bytes", PasswordMaxBytes)
	ErrUserNotFound           = errors.New("user not found")
	ErrEmailAlreadyRegistered = errors.New("email is already registered")
)

// NormalizeEmail trims and lowercases an email. Every read and write of users.email goes through it, so the unique
// index compares one canonical form.
func NormalizeEmail(email string) string {
	return strings.ToLower(strings.TrimSpace(email))
}

type RegisterRequest struct {
	Email    string `json:"email" validate:"required,email,max=255"`
	Password string `json:"password" validate:"required"`
	FullName string `json:"full_name" validate:"required,min=1,max=150"`
	ClientID string `json:"client_id" validate:"required"`
}

type VerifyEmailRequest struct {
	Token string `json:"token" validate:"required"`
}

type ForgotPasswordRequest struct {
	Email    string `json:"email" validate:"required,email,max=255"`
	ClientID string `json:"client_id" validate:"required"`
}

type ResetPasswordRequest struct {
	Token       string `json:"token" validate:"required"`
	NewPassword string `json:"new_password" validate:"required"`
}

type ChangePasswordRequest struct {
	CurrentPassword string `json:"current_password" validate:"required"`
	NewPassword     string `json:"new_password" validate:"required"`
}

type FeaturesResponse struct {
	Registration      bool `json:"registration"`
	EmailVerification bool `json:"email_verification"`
	PasswordReset     bool `json:"password_reset"`
}

type RoleSummary struct {
	ID        string  `json:"id"`
	Key       *string `json:"key"`
	Name      string  `json:"name"`
	ScopeType string  `json:"scope_type"`
	ScopeID   string  `json:"scope_id"`
}

type AccessResponse struct {
	Global []string                       `json:"global"`
	Scopes map[string]map[string][]string `json:"scopes"`
}

type RegisterResponse struct {
	ID            string `json:"id"`
	Email         string `json:"email"`
	FullName      string `json:"full_name"`
	EmailVerified bool   `json:"email_verified"`
}

type MeResponse struct {
	ID            string         `json:"id"`
	Email         string         `json:"email"`
	FullName      string         `json:"full_name"`
	EmailVerified bool           `json:"email_verified"`
	Roles         []RoleSummary  `json:"roles"`
	Access        AccessResponse `json:"access"`
	CreatedAt     time.Time      `json:"created_at"`
}
