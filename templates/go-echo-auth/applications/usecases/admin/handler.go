package admin

import (
	"go-serviceboilerplate/infrastructures/configurations"
	repositoryOAuth "go-serviceboilerplate/infrastructures/repositories/oauth"
	repositoryRolePermissions "go-serviceboilerplate/infrastructures/repositories/role_permissions"
	repositoryUsers "go-serviceboilerplate/infrastructures/repositories/users"

	"context"
	"fmt"
	usecaseAccounts "go-serviceboilerplate/applications/usecases/accounts"
	"go-serviceboilerplate/commons/constants"
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/commons/utils"
	"slices"
	"strings"
	"time"
)

type AdminUsecase struct {
	configs         *configurations.Configs
	accountsUsecase *usecaseAccounts.AccountsUsecase
	usersRepo       *repositoryUsers.UsersRepositories
	rolesRepo       *repositoryRolePermissions.RolePermissionsRepositories
	oauthRepo       *repositoryOAuth.OAuthRepositories
}

func NewAdminUsecase(
	configs *configurations.Configs,
	accountsUsecase *usecaseAccounts.AccountsUsecase,
	usersRepo *repositoryUsers.UsersRepositories,
	rolesRepo *repositoryRolePermissions.RolePermissionsRepositories,
	oauthRepo *repositoryOAuth.OAuthRepositories,
) *AdminUsecase {
	return &AdminUsecase{configs, accountsUsecase, usersRepo, rolesRepo, oauthRepo}
}

// ListPermissions returns the permission catalog grouped by category, in catalog order.
func (u *AdminUsecase) ListPermissions(ctx context.Context) ([]models.PermissionGroup, error) {
	permissions, err := u.rolesRepo.ListPermissions(ctx)
	if err != nil {
		return nil, err
	}

	groups := []models.PermissionGroup{}
	for _, permission := range permissions {
		if len(groups) == 0 || groups[len(groups)-1].Category != permission.Category {
			groups = append(groups, models.PermissionGroup{Category: permission.Category})
		}
		last := &groups[len(groups)-1]
		last.Permissions = append(last.Permissions, permission)
	}

	return groups, nil
}

// ListRoles returns every role, system roles first.
func (u *AdminUsecase) ListRoles(ctx context.Context) ([]models.RoleResponse, error) {
	roles, err := u.rolesRepo.ListRoles(ctx)
	if err != nil {
		return nil, err
	}

	responses := make([]models.RoleResponse, 0, len(roles))
	for _, role := range roles {
		responses = append(responses, toRoleResponse(role))
	}

	return responses, nil
}

// GetRole returns one role with its permissions.
func (u *AdminUsecase) GetRole(ctx context.Context, roleID string) (*models.RoleResponse, error) {
	role, err := u.rolesRepo.GetRole(ctx, roleID)
	if err != nil {
		return nil, u.mapRoleError(err)
	}

	response := toRoleResponse(*role)
	return &response, nil
}

// CreateRole creates a custom role. The caller can only grant permissions they hold themselves, so creating a role
// is never a way to gain permissions. Unknown permissions are refused with 400 and a taken name with 409.
func (u *AdminUsecase) CreateRole(ctx context.Context, req models.CreateRoleRequest) (*models.RoleResponse, error) {
	current, err := currentActor(ctx)
	if err != nil {
		return nil, err
	}

	name := strings.TrimSpace(req.Name)
	if name == "" {
		return nil, utils.NewClientError(models.ErrRoleNameRequired)
	}
	keys, err := u.validPermissionKeys(ctx, req.Permissions)
	if err != nil {
		return nil, err
	}
	if !holdsAll(current.Permissions, keys) {
		return nil, forbiddenError(models.ErrGrantOnlyHeldPermissions)
	}

	role := &models.Role{Name: name, Description: req.Description, CreatedBy: &current.ID, UpdatedBy: &current.ID}
	if err := u.rolesRepo.CreateRole(ctx, role, keys); err != nil {
		return nil, u.mapRoleError(err)
	}

	return u.GetRole(ctx, role.ID)
}

// UpdateRole changes the name, description or permissions of a custom role. System roles are read-only (403). The
// caller can only add permissions they hold themselves.
func (u *AdminUsecase) UpdateRole(ctx context.Context, req models.UpdateRoleRequest) (*models.RoleResponse, error) {
	current, err := currentActor(ctx)
	if err != nil {
		return nil, err
	}

	role, err := u.rolesRepo.GetRole(ctx, req.ID)
	if err != nil {
		return nil, u.mapRoleError(err)
	}
	if role.IsSystem {
		return nil, u.mapRoleError(models.ErrSystemRoleReadOnly)
	}

	fields := map[string]any{"updated_by": current.ID}
	if req.Name != nil {
		name := strings.TrimSpace(*req.Name)
		if name == "" {
			return nil, utils.NewClientError(models.ErrRoleNameEmpty)
		}
		fields["name"] = name
	}
	if req.Description != nil {
		fields["description"] = *req.Description
	}

	var keys *[]string
	if req.Permissions != nil {
		valid, err := u.validPermissionKeys(ctx, *req.Permissions)
		if err != nil {
			return nil, err
		}

		existing := permissionKeys(*role)
		for _, key := range valid {
			if !slices.Contains(existing, key) && !current.Permissions.Has(key) {
				return nil, forbiddenError(models.ErrGrantOnlyHeldPermissions)
			}
		}
		keys = &valid
	}

	if err := u.rolesRepo.UpdateRole(ctx, role.ID, fields, keys); err != nil {
		return nil, u.mapRoleError(err)
	}

	return u.GetRole(ctx, role.ID)
}

// DeleteRole deletes a custom role. System roles cannot be deleted (403) and a role that a user still holds
// cannot either (409).
func (u *AdminUsecase) DeleteRole(ctx context.Context, roleID string) error {
	role, err := u.rolesRepo.GetRole(ctx, roleID)
	if err != nil {
		return u.mapRoleError(err)
	}
	if role.IsSystem {
		return u.mapRoleError(models.ErrSystemRoleReadOnly)
	}

	holders, err := u.rolesRepo.CountRoleHolders(ctx, role.ID)
	if err != nil {
		return err
	}
	if holders > 0 {
		return u.mapRoleError(models.ErrRoleInUse)
	}

	return u.mapRoleError(u.rolesRepo.DeleteRole(ctx, role.ID))
}

// ListUsers returns one page of users with their roles.
func (u *AdminUsecase) ListUsers(ctx context.Context, queries *models.Queries) ([]models.AdminUserResponse, models.QueryListMetadata, error) {
	users, metadata, err := u.usersRepo.List(ctx, queries)
	if err != nil {
		return nil, metadata, err
	}

	responses := make([]models.AdminUserResponse, 0, len(users))
	for _, user := range users {
		response, err := u.toUserResponse(ctx, user)
		if err != nil {
			return nil, metadata, err
		}
		responses = append(responses, *response)
	}

	return responses, metadata, nil
}

// GetUser returns one user with their roles.
func (u *AdminUsecase) GetUser(ctx context.Context, userID string) (*models.AdminUserResponse, error) {
	user, err := u.usersRepo.GetByID(ctx, userID)
	if err != nil {
		return nil, u.mapUserError(err)
	}

	return u.toUserResponse(ctx, *user)
}

// UpdateUser suspends or unsuspends a user and marks their email verified or not. Suspending revokes every session of
// the user. It refuses the env-managed account (403) and suspending the last active admin (409).
func (u *AdminUsecase) UpdateUser(ctx context.Context, req models.AdminUpdateUserRequest) (*models.AdminUserResponse, error) {
	user, err := u.loadManagedUser(ctx, req.ID)
	if err != nil {
		return nil, err
	}

	fields := map[string]any{}
	suspending := false
	if req.Suspended != nil {
		switch {
		case *req.Suspended && user.SuspendedAt == nil:
			roles, err := u.rolesRepo.GetUserRoles(ctx, user.ID)
			if err != nil {
				return nil, err
			}
			if err := u.ensureNotLastAdmin(ctx, user, roles); err != nil {
				return nil, err
			}
			fields["suspended_at"] = time.Now()
			suspending = true
		case !*req.Suspended && user.SuspendedAt != nil:
			fields["suspended_at"] = nil
		}
	}
	if req.EmailVerified != nil {
		if *req.EmailVerified && user.EmailVerifiedAt == nil {
			fields["email_verified_at"] = time.Now()
		} else if !*req.EmailVerified && user.EmailVerifiedAt != nil {
			fields["email_verified_at"] = nil
		}
	}

	if err := u.usersRepo.Update(ctx, user.ID, fields); err != nil {
		return nil, u.mapUserError(err)
	}
	if suspending {
		if _, err := u.oauthRepo.RevokeUserSessions(ctx, user.ID, ""); err != nil {
			return nil, err
		}
	}

	return u.GetUser(ctx, user.ID)
}

// ReplaceUserRoles makes the given roles the user's role set. The caller must hold every permission of each role
// they add or remove, so nobody can hand out or take away more than they have: an admin can appoint admins and
// editors, an editor can appoint nobody. The superadmin role is never assignable, the last active admin cannot lose
// the admin role, and the env-managed account is refused.
func (u *AdminUsecase) ReplaceUserRoles(ctx context.Context, req models.AdminReplaceRolesRequest) (*models.AdminUserResponse, error) {
	current, err := currentActor(ctx)
	if err != nil {
		return nil, err
	}
	user, err := u.loadManagedUser(ctx, req.ID)
	if err != nil {
		return nil, err
	}

	roleIDs := slices.Compact(slices.Sorted(slices.Values(req.RoleIDs)))
	newRoles, err := u.rolesRepo.GetRolesByIDs(ctx, roleIDs)
	if err != nil {
		return nil, err
	}
	if len(newRoles) != len(roleIDs) {
		return nil, utils.NewClientError(models.ErrRoleNotFound)
	}
	for _, role := range newRoles {
		if role.Key != nil && *role.Key == constants.ROLE_SUPERADMIN {
			return nil, forbiddenError(models.ErrSuperadminNotAssignable)
		}
	}

	currentRoles, err := u.rolesRepo.GetUserRoles(ctx, user.ID)
	if err != nil {
		return nil, err
	}

	var changed []models.Role
	var removed []models.Role
	for _, role := range newRoles {
		if !slices.ContainsFunc(currentRoles, func(held models.Role) bool { return held.ID == role.ID }) {
			changed = append(changed, role)
		}
	}
	for _, role := range currentRoles {
		if !slices.ContainsFunc(newRoles, func(kept models.Role) bool { return kept.ID == role.ID }) {
			changed = append(changed, role)
			removed = append(removed, role)
		}
	}

	for _, role := range changed {
		if !holdsAll(current.Permissions, permissionKeys(role)) {
			return nil, forbiddenError(fmt.Errorf("%w: %s", models.ErrRoleChangeNotPermitted, role.Name))
		}
	}
	if slices.ContainsFunc(removed, func(role models.Role) bool { return role.Key != nil && *role.Key == constants.ROLE_ADMIN }) {
		if err := u.ensureNotLastAdmin(ctx, user, currentRoles); err != nil {
			return nil, err
		}
	}

	if err := u.rolesRepo.ReplaceUserRoles(ctx, user.ID, roleIDs, &current.ID); err != nil {
		return nil, err
	}

	return u.GetUser(ctx, user.ID)
}

// SendPasswordReset creates a password reset link for the user. With email configured it is sent to the user and
// the response only says so; with the mailer off the link is returned so the admin can hand it over. The client's
// reset_password_url is used, defaulting to the client the admin is logged in through. It refuses the env-managed
// account.
func (u *AdminUsecase) SendPasswordReset(ctx context.Context, req models.AdminPasswordResetRequest) (*models.AdminPasswordResetResponse, error) {
	current, err := currentActor(ctx)
	if err != nil {
		return nil, err
	}
	user, err := u.loadManagedUser(ctx, req.ID)
	if err != nil {
		return nil, err
	}

	clientID := req.ClientID
	if clientID == "" {
		clientID = current.ClientID
	}

	link, err := u.accountsUsecase.CreatePasswordResetLink(ctx, user, clientID)
	if err != nil {
		return nil, err
	}
	if !u.accountsUsecase.MailerEnabled() {
		return &models.AdminPasswordResetResponse{Sent: false, ResetLink: link}, nil
	}
	if err := u.accountsUsecase.SendPasswordResetEmail(ctx, user, clientID, link); err != nil {
		return nil, err
	}

	return &models.AdminPasswordResetResponse{Sent: true}, nil
}

// RevokeUserSessions logs the user out everywhere. Access tokens already issued stay valid until they expire. It
// refuses the env-managed account.
func (u *AdminUsecase) RevokeUserSessions(ctx context.Context, userID string) (int64, error) {
	user, err := u.loadManagedUser(ctx, userID)
	if err != nil {
		return 0, err
	}

	return u.oauthRepo.RevokeUserSessions(ctx, user.ID, "")
}
