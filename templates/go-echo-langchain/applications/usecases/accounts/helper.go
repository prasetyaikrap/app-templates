package accounts

import (
	"context"
	"errors"
	"fmt"
	"go-serviceboilerplate/commons/constants"
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/commons/utils"
	"go-serviceboilerplate/infrastructures/mailers"
	"go-serviceboilerplate/infrastructures/security"
	"net/http"
	"net/url"
	"time"
)

func mailDisabledError() error {
	return utils.NewInvariantError(models.ErrMailerDisabled).SetCode(http.StatusServiceUnavailable)
}

func managedByEnvironmentError() error {
	return utils.NewAuthorizationError(models.ErrManagedByEnvironment)
}

func passwordPolicyError(err error) error {
	if errors.Is(err, models.ErrPasswordTooShort) || errors.Is(err, models.ErrPasswordTooLong) {
		return utils.NewClientError(err)
	}

	return err
}

func (u *AccountsUsecase) clientOrError(clientID string) (*models.OAuthClient, error) {
	client, ok := u.clients.Get(clientID)
	if !ok {
		return nil, utils.NewClientError(models.ErrUnknownClient)
	}

	return client, nil
}

// issueLink creates a single-use token of the given purpose for the user and returns the link a client app opens
// to use it. The token is stored hashed.
func (u *AccountsUsecase) issueLink(ctx context.Context, user *models.User, purpose, baseURL string, ttl time.Duration) (string, error) {
	token, err := security.RandomToken(userTokenBytes)
	if err != nil {
		return "", err
	}

	err = u.userTokensRepo.Create(ctx, &models.UserToken{
		TokenHash: security.HashToken(token),
		UserID:    user.ID,
		Purpose:   purpose,
		ExpiresAt: time.Now().Add(ttl),
	})
	if err != nil {
		return "", err
	}

	return buildActionLink(baseURL, token)
}

func (u *AccountsUsecase) sendLinkEmail(ctx context.Context, user *models.User, client *models.OAuthClient, template, link string, ttl time.Duration) error {
	msg, err := mailers.Render(template, user.Email, models.EmailTemplateData{
		AppName:   client.Name,
		Name:      user.FullName,
		Link:      link,
		ExpiresIn: ttl.String(),
	})
	if err != nil {
		return err
	}

	mailers.SendAsync(ctx, u.configs, u.mailer, msg)

	return nil
}

func (u *AccountsUsecase) userClaims(ctx context.Context) (*models.AccessTokenClaims, error) {
	claims, ok := utils.AccessTokenClaimsFromContext(ctx)
	if !ok || claims.IsService() {
		return nil, utils.NewAuthorizationError(models.ErrEndpointForUsers)
	}

	return claims, nil
}

func (u *AccountsUsecase) userError(err error) error {
	if errors.Is(err, models.ErrUserNotFound) {
		return utils.NewNotFoundError(err)
	}

	return err
}

func (u *AccountsUsecase) createSuperadmin(ctx context.Context) error {
	config := u.configs.Envs.Auth.Superadmin

	if config.Password == "" {
		u.configs.Logger.WarnContext(ctx, "SUPERADMIN_EMAIL is set but SUPERADMIN_PASSWORD is not, so the superadmin account was not created")
		return nil
	}
	if err := security.ValidatePasswordPolicy(config.Password); err != nil {
		return fmt.Errorf("superadmin sync: SUPERADMIN_PASSWORD does not meet the password policy: %w", err)
	}

	hash, err := u.passwordHash.Hash(config.Password)
	if err != nil {
		return fmt.Errorf("superadmin sync: %w", err)
	}

	now := time.Now()
	user := &models.User{Email: config.Email, PasswordHash: hash, FullName: config.Name, IsSystem: true, EmailVerifiedAt: &now}
	if err := u.usersRepo.Create(ctx, user, constants.ROLE_SUPERADMIN); err != nil {
		if errors.Is(err, models.ErrEmailAlreadyRegistered) {
			return emailCollisionError(config.Email)
		}

		return fmt.Errorf("superadmin sync: %w", err)
	}

	u.configs.Logger.InfoContext(ctx, "Superadmin created", "email", config.Email)

	return nil
}

func (u *AccountsUsecase) updateSuperadmin(ctx context.Context, user *models.User) error {
	config := u.configs.Envs.Auth.Superadmin
	fields := map[string]any{}
	changes := []string{}

	if user.Email != config.Email {
		fields["email"] = config.Email
		changes = append(changes, "email")
	}
	if config.Name != "" && user.FullName != config.Name {
		fields["full_name"] = config.Name
		changes = append(changes, "name")
	}
	if user.EmailVerifiedAt == nil {
		fields["email_verified_at"] = time.Now()
		changes = append(changes, "email_verified")
	}
	if user.SuspendedAt != nil {
		fields["suspended_at"] = nil
		changes = append(changes, "re-enabled")
	}

	passwordChanged := false
	if config.Password != "" && u.passwordHash.Compare(user.PasswordHash, config.Password) != nil {
		if err := security.ValidatePasswordPolicy(config.Password); err != nil {
			return fmt.Errorf("superadmin sync: SUPERADMIN_PASSWORD does not meet the password policy: %w", err)
		}
		hash, err := u.passwordHash.Hash(config.Password)
		if err != nil {
			return fmt.Errorf("superadmin sync: %w", err)
		}

		fields["password_hash"] = hash
		changes = append(changes, "password")
		passwordChanged = true
	}

	if err := u.usersRepo.Update(ctx, user.ID, fields); err != nil {
		if errors.Is(err, models.ErrEmailAlreadyRegistered) {
			return emailCollisionError(config.Email)
		}

		return fmt.Errorf("superadmin sync: %w", err)
	}
	if err := u.rolesRepo.AddUserRoleByKey(ctx, user.ID, constants.ROLE_SUPERADMIN); err != nil {
		return fmt.Errorf("superadmin sync: %w", err)
	}

	if passwordChanged {
		revoked, err := u.oauthRepo.RevokeUserSessions(ctx, user.ID, "")
		if err != nil {
			return fmt.Errorf("superadmin sync: %w", err)
		}
		u.configs.Logger.InfoContext(ctx, "Superadmin password replaced, sessions revoked", "sessions_revoked", revoked)
	}
	if len(changes) > 0 {
		u.configs.Logger.InfoContext(ctx, "Superadmin synced from environment", "changed", changes)
	}

	return nil
}

func (u *AccountsUsecase) disableSuperadmin(ctx context.Context, user *models.User) error {
	if user == nil {
		return nil
	}

	if user.SuspendedAt == nil {
		if err := u.usersRepo.Update(ctx, user.ID, map[string]any{"suspended_at": time.Now()}); err != nil {
			return fmt.Errorf("superadmin sync: %w", err)
		}
		u.configs.Logger.WarnContext(ctx, "SUPERADMIN_EMAIL is not set, the superadmin account was disabled")
	}

	if _, err := u.oauthRepo.RevokeUserSessions(ctx, user.ID, ""); err != nil {
		return fmt.Errorf("superadmin sync: %w", err)
	}

	return nil
}

func emailCollisionError(email string) error {
	return fmt.Errorf("superadmin sync: SUPERADMIN_EMAIL %q already belongs to another account; change SUPERADMIN_EMAIL or that account's email (accounts are never merged)", email)
}

// buildActionLink returns the client's link URL (verify_email_url or reset_password_url) with the token added as the
// "token" query parameter. Query parameters already on the URL are kept.
func buildActionLink(baseURL, token string) (string, error) {
	parsed, err := url.Parse(baseURL)
	if err != nil {
		return "", fmt.Errorf("accounts build link from %q: %w", baseURL, err)
	}

	query := parsed.Query()
	query.Set("token", token)
	parsed.RawQuery = query.Encode()

	return parsed.String(), nil
}

// summarizeRoles turns the roles of a user into the response summaries and the access contract: the permission keys
// of global roles under global, the ones of scoped roles under scopes[scope type][scope id]. Keys are sorted and
// the lists and maps are never nil.
func summarizeRoles(assignments []models.UserRoleAssignment) ([]models.RoleSummary, models.AccessResponse) {
	summaries := make([]models.RoleSummary, 0, len(assignments))
	global := models.PermissionSet{}
	scoped := map[string]map[string]models.PermissionSet{}
	for _, assignment := range assignments {
		summaries = append(summaries, models.RoleSummary{ID: assignment.ID, Key: assignment.Key, Name: assignment.Name, ScopeType: assignment.ScopeType, ScopeID: assignment.ScopeID})

		target := global
		if assignment.ScopeType != constants.SCOPE_GLOBAL {
			if scoped[assignment.ScopeType] == nil {
				scoped[assignment.ScopeType] = map[string]models.PermissionSet{}
			}
			if scoped[assignment.ScopeType][assignment.ScopeID] == nil {
				scoped[assignment.ScopeType][assignment.ScopeID] = models.PermissionSet{}
			}
			target = scoped[assignment.ScopeType][assignment.ScopeID]
		}
		for _, permission := range assignment.Permissions {
			target[permission.PermissionKey] = struct{}{}
		}
	}

	access := models.AccessResponse{Global: global.Keys(), Scopes: map[string]map[string][]string{}}
	for scopeType, ids := range scoped {
		access.Scopes[scopeType] = map[string][]string{}
		for scopeID, set := range ids {
			access.Scopes[scopeType][scopeID] = set.Keys()
		}
	}

	return summaries, access
}
