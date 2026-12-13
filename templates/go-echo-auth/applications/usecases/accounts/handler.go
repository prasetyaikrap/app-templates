package accounts

import (
	"context"
	"errors"
	"fmt"
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/commons/utils"
	"go-serviceboilerplate/infrastructures/configurations"
	"go-serviceboilerplate/infrastructures/mailers"
	"go-serviceboilerplate/infrastructures/oauth_clients"
	repositoryOAuth "go-serviceboilerplate/infrastructures/repositories/oauth"
	repositoryRolePermissions "go-serviceboilerplate/infrastructures/repositories/role_permissions"
	repositoryUserTokens "go-serviceboilerplate/infrastructures/repositories/user_tokens"
	repositoryUsers "go-serviceboilerplate/infrastructures/repositories/users"
	"go-serviceboilerplate/infrastructures/security"
	"net/http"
	"time"
)

type AccountsUsecase struct {
	configs        *configurations.Configs
	clients        *oauth_clients.Registry
	mailer         mailers.Mailer
	usersRepo      *repositoryUsers.UsersRepositories
	oauthRepo      *repositoryOAuth.OAuthRepositories
	userTokensRepo *repositoryUserTokens.UserTokensRepositories
	rolesRepo      *repositoryRolePermissions.RolePermissionsRepositories
	passwordHash   *security.PasswordHashSecurity
}

func NewAccountsUsecase(
	configs *configurations.Configs,
	clients *oauth_clients.Registry,
	mailer mailers.Mailer,
	usersRepo *repositoryUsers.UsersRepositories,
	oauthRepo *repositoryOAuth.OAuthRepositories,
	userTokensRepo *repositoryUserTokens.UserTokensRepositories,
	rolesRepo *repositoryRolePermissions.RolePermissionsRepositories,
	passwordHash *security.PasswordHashSecurity,
) *AccountsUsecase {
	return &AccountsUsecase{configs, clients, mailer, usersRepo, oauthRepo, userTokensRepo, rolesRepo, passwordHash}
}

// Register creates an account with the member role. It returns 409 when the email is taken and 400 for a weak
// password or an unknown client. When the mailer is on, a verification email is sent in the background; the account
// works without it (apps decide which features need a verified email).
func (u *AccountsUsecase) Register(ctx context.Context, req models.RegisterRequest) (*models.RegisterResponse, error) {
	client, err := u.clientOrError(req.ClientID)
	if err != nil {
		return nil, err
	}
	if err := security.ValidatePasswordPolicy(req.Password); err != nil {
		return nil, passwordPolicyError(err)
	}

	hash, err := u.passwordHash.Hash(req.Password)
	if err != nil {
		return nil, err
	}

	user := &models.User{Email: req.Email, PasswordHash: hash, FullName: req.FullName}
	if err := u.usersRepo.Create(ctx, user); err != nil {
		if errors.Is(err, models.ErrEmailAlreadyRegistered) {
			return nil, utils.NewClientError(err).SetCode(http.StatusConflict)
		}

		return nil, err
	}

	if u.mailer.Enabled() && client.VerifyEmailURL != "" {
		link, err := u.issueLink(ctx, user, models.UserTokenPurposeVerifyEmail, client.VerifyEmailURL, verifyEmailTokenTTL)
		if err == nil {
			err = u.sendLinkEmail(ctx, user, client, models.EmailTemplateVerifyEmail, link, verifyEmailTokenTTL)
		}
		if err != nil {
			u.configs.Logger.ErrorContext(ctx, "Preparing the verification email failed", "user_id", user.ID, "error", err)
		}
	}

	return &models.RegisterResponse{ID: user.ID, Email: user.Email, FullName: user.FullName, EmailVerified: false}, nil
}

// VerifyEmail marks the email of the token's user as verified. It returns 400 when the token is unknown, expired,
// already used or not a verification token.
func (u *AccountsUsecase) VerifyEmail(ctx context.Context, token string) error {
	userToken, err := u.userTokensRepo.Consume(ctx, security.HashToken(token), models.UserTokenPurposeVerifyEmail)
	if err != nil {
		if errors.Is(err, models.ErrUserTokenInvalid) {
			return utils.NewClientError(models.ErrInvalidEmailToken)
		}

		return err
	}

	return u.usersRepo.Update(ctx, userToken.UserID, map[string]any{"email_verified_at": time.Now()})
}

// ResendVerification sends a new verification email to the logged-in user. It returns 503 when the mailer is off,
// 400 when the email is already verified, and never sends to the env-managed account.
func (u *AccountsUsecase) ResendVerification(ctx context.Context) error {
	if !u.mailer.Enabled() {
		return mailDisabledError()
	}

	claims, err := u.userClaims(ctx)
	if err != nil {
		return err
	}
	user, err := u.usersRepo.GetByID(ctx, claims.Subject)
	if err != nil {
		return u.userError(err)
	}
	if user.IsSystem {
		return managedByEnvironmentError()
	}
	if user.EmailVerifiedAt != nil {
		return utils.NewClientError(models.ErrEmailAlreadyVerified)
	}

	client, err := u.clientOrError(claims.ClientID)
	if err != nil {
		return err
	}
	if client.VerifyEmailURL == "" {
		return utils.NewClientError(models.ErrNoVerifyEmailURL)
	}

	link, err := u.issueLink(ctx, user, models.UserTokenPurposeVerifyEmail, client.VerifyEmailURL, verifyEmailTokenTTL)
	if err != nil {
		return fmt.Errorf("accounts resend verification: %w", err)
	}

	return u.sendLinkEmail(ctx, user, client, models.EmailTemplateVerifyEmail, link, verifyEmailTokenTTL)
}

// ForgotPassword sends a reset link when the email belongs to a regular, active account. The result is the same for
// unknown, suspended and env-managed accounts (nothing is sent), so it cannot be used to find out who has an account.
// It returns 503 when the mailer is off and 400 for an unknown client.
func (u *AccountsUsecase) ForgotPassword(ctx context.Context, req models.ForgotPasswordRequest) error {
	if !u.mailer.Enabled() {
		return mailDisabledError()
	}

	client, err := u.clientOrError(req.ClientID)
	if err != nil {
		return err
	}

	user, err := u.usersRepo.GetByEmail(ctx, req.Email)
	if err != nil {
		if errors.Is(err, models.ErrUserNotFound) {
			return nil
		}

		return err
	}
	if user.IsSystem || user.SuspendedAt != nil || client.ResetPasswordURL == "" {
		return nil
	}

	link, err := u.issueLink(ctx, user, models.UserTokenPurposeResetPassword, client.ResetPasswordURL, resetPasswordTokenTTL)
	if err != nil {
		u.configs.Logger.ErrorContext(ctx, "Creating the reset link failed", "user_id", user.ID, "error", err)
		return nil
	}
	if err := u.sendLinkEmail(ctx, user, client, models.EmailTemplateResetPassword, link, resetPasswordTokenTTL); err != nil {
		u.configs.Logger.ErrorContext(ctx, "Preparing the reset email failed", "user_id", user.ID, "error", err)
	}

	return nil
}

// ResetPassword sets a new password with a reset token and revokes every session of the user. It returns 400 for a
// weak password or an invalid token and refuses the env-managed account.
func (u *AccountsUsecase) ResetPassword(ctx context.Context, req models.ResetPasswordRequest) error {
	if err := security.ValidatePasswordPolicy(req.NewPassword); err != nil {
		return passwordPolicyError(err)
	}

	userToken, err := u.userTokensRepo.Consume(ctx, security.HashToken(req.Token), models.UserTokenPurposeResetPassword)
	if err != nil {
		if errors.Is(err, models.ErrUserTokenInvalid) {
			return utils.NewClientError(models.ErrInvalidEmailToken)
		}

		return err
	}

	user, err := u.usersRepo.GetByID(ctx, userToken.UserID)
	if err != nil {
		return u.userError(err)
	}
	if user.IsSystem {
		return managedByEnvironmentError()
	}

	hash, err := u.passwordHash.Hash(req.NewPassword)
	if err != nil {
		return err
	}
	if err := u.usersRepo.Update(ctx, user.ID, map[string]any{"password_hash": hash}); err != nil {
		return err
	}

	_, err = u.oauthRepo.RevokeUserSessions(ctx, user.ID, "")
	return err
}

// Features tells client apps which flows are available, so they can hide the links of those that are not.
func (u *AccountsUsecase) Features(ctx context.Context) models.FeaturesResponse {
	return models.FeaturesResponse{
		Registration:      true,
		EmailVerification: u.mailer.Enabled(),
		PasswordReset:     u.mailer.Enabled(),
	}
}

// GetMe returns the logged-in user's profile with their roles and effective permission keys.
func (u *AccountsUsecase) GetMe(ctx context.Context) (*models.MeResponse, error) {
	claims, err := u.userClaims(ctx)
	if err != nil {
		return nil, err
	}

	user, err := u.usersRepo.GetByID(ctx, claims.Subject)
	if err != nil {
		return nil, u.userError(err)
	}
	roles, err := u.rolesRepo.GetUserRoles(ctx, user.ID)
	if err != nil {
		return nil, err
	}

	permissions := models.PermissionSet{}
	summaries := make([]models.RoleSummary, 0, len(roles))
	for _, role := range roles {
		summaries = append(summaries, models.RoleSummary{ID: role.ID, Key: role.Key, Name: role.Name})
		for _, permission := range role.Permissions {
			permissions[permission.PermissionKey] = struct{}{}
		}
	}

	return &models.MeResponse{
		ID:            user.ID,
		Email:         user.Email,
		FullName:      user.FullName,
		EmailVerified: user.EmailVerifiedAt != nil,
		Roles:         summaries,
		Permissions:   permissions.Keys(),
		CreatedAt:     user.CreatedAt,
	}, nil
}

// ChangePassword sets a new password after checking the current one, and revokes every other session of the user.
// The session making the request stays logged in. It refuses the env-managed account.
func (u *AccountsUsecase) ChangePassword(ctx context.Context, req models.ChangePasswordRequest) error {
	claims, err := u.userClaims(ctx)
	if err != nil {
		return err
	}
	user, err := u.usersRepo.GetByID(ctx, claims.Subject)
	if err != nil {
		return u.userError(err)
	}
	if user.IsSystem {
		return managedByEnvironmentError()
	}

	if err := u.passwordHash.Compare(user.PasswordHash, req.CurrentPassword); err != nil {
		if security.IsMismatch(err) {
			return utils.NewClientError(models.ErrCurrentPasswordIncorrect)
		}

		return err
	}
	if err := security.ValidatePasswordPolicy(req.NewPassword); err != nil {
		return passwordPolicyError(err)
	}

	hash, err := u.passwordHash.Hash(req.NewPassword)
	if err != nil {
		return err
	}
	if err := u.usersRepo.Update(ctx, user.ID, map[string]any{"password_hash": hash}); err != nil {
		return err
	}

	_, err = u.oauthRepo.RevokeUserSessions(ctx, user.ID, claims.SessionID)
	return err
}

// RevokeAllSessions logs the user out everywhere by revoking all their sessions, including the current one. Access
// tokens already issued stay valid until they expire.
func (u *AccountsUsecase) RevokeAllSessions(ctx context.Context) error {
	claims, err := u.userClaims(ctx)
	if err != nil {
		return err
	}

	_, err = u.oauthRepo.RevokeUserSessions(ctx, claims.Subject, "")
	return err
}

// CreatePasswordResetLink issues a password reset token for the user and returns the link, using the reset_password_url
// of the client. It never sends email; the caller decides what to do with the link. It refuses the env-managed account.
func (u *AccountsUsecase) CreatePasswordResetLink(ctx context.Context, user *models.User, clientID string) (string, error) {
	if user.IsSystem {
		return "", managedByEnvironmentError()
	}

	client, err := u.clientOrError(clientID)
	if err != nil {
		return "", err
	}
	if client.ResetPasswordURL == "" {
		return "", utils.NewClientError(models.ErrNoResetPasswordURL)
	}

	link, err := u.issueLink(ctx, user, models.UserTokenPurposeResetPassword, client.ResetPasswordURL, resetPasswordTokenTTL)
	if err != nil {
		return "", fmt.Errorf("accounts create reset link: %w", err)
	}

	return link, nil
}

// SendPasswordResetEmail sends the user a password reset email in the background. The link comes from
// CreatePasswordResetLink. It returns an error when the mailer is off.
func (u *AccountsUsecase) SendPasswordResetEmail(ctx context.Context, user *models.User, clientID, link string) error {
	if !u.mailer.Enabled() {
		return mailDisabledError()
	}

	client, err := u.clientOrError(clientID)
	if err != nil {
		return err
	}

	return u.sendLinkEmail(ctx, user, client, models.EmailTemplateResetPassword, link, resetPasswordTokenTTL)
}

// MailerEnabled reports whether email is configured (MAILER is log or smtp).
func (u *AccountsUsecase) MailerEnabled() bool {
	return u.mailer.Enabled()
}

// SyncSuperadmin brings the env-managed break-glass account in line with SUPERADMIN_EMAIL, SUPERADMIN_PASSWORD and
// SUPERADMIN_NAME. Run it on every startup after the RBAC seed. Environment is the source of truth:
//   - no account yet: it is created (is_system, email verified, role superadmin), when email and password are set
//   - email changed: the email is updated; another account already using it is an error, accounts are never merged
//   - password set and different from the stored one: it is replaced and every session of the account is revoked
//   - password unset: the stored password stays
//   - email set: the account holds superadmin, has a verified email and is not suspended
//   - email unset: the account is suspended and its sessions are revoked; setting the email again re-enables it
//
// It returns an error, which should stop startup, when the sync cannot be completed. Logs name what changed and
// never include the password.
func (u *AccountsUsecase) SyncSuperadmin(ctx context.Context) error {
	config := u.configs.Envs.Auth.Superadmin

	existing, err := u.usersRepo.GetSystemUser(ctx)
	missing := errors.Is(err, models.ErrUserNotFound)
	if err != nil && !missing {
		return fmt.Errorf("superadmin sync: %w", err)
	}

	if config.Email == "" {
		return u.disableSuperadmin(ctx, existing)
	}
	if missing {
		return u.createSuperadmin(ctx)
	}

	return u.updateSuperadmin(ctx, existing)
}
