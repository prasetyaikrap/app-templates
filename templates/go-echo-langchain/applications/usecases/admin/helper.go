package admin

import (
	"context"
	"errors"
	"fmt"
	"go-serviceboilerplate/commons/constants"
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/commons/utils"
	"net/http"
	"slices"
)

type actor struct {
	ID          string
	ClientID    string
	Permissions models.PermissionSet
}

// currentActor returns the admin making the request: the user from the token and the permissions the permission
// middleware loaded from the database. It fails when either is missing, which means the route was not protected.
func currentActor(ctx context.Context) (*actor, error) {
	claims, ok := utils.AccessTokenClaimsFromContext(ctx)
	if !ok || claims.IsService() {
		return nil, utils.NewAuthorizationError(models.ErrEndpointForUsers)
	}
	permissions, ok := utils.PermissionSetFromContext(ctx)
	if !ok {
		return nil, utils.NewAuthorizationError(models.ErrPermissionsNotLoaded)
	}

	return &actor{ID: claims.Subject, ClientID: claims.ClientID, Permissions: permissions}, nil
}

// holdsAll reports whether the set holds every permission. Unlike PermissionSet.HasAll it is true for an empty list,
// as holding no permission needs nothing.
func holdsAll(set models.PermissionSet, permissions []string) bool {
	for _, permission := range permissions {
		if !set.Has(permission) {
			return false
		}
	}

	return true
}

func permissionKeys(role models.Role) []string {
	keys := make([]string, 0, len(role.Permissions))
	for _, permission := range role.Permissions {
		keys = append(keys, permission.PermissionKey)
	}

	return keys
}

func notFound(err error) error {
	return utils.NewNotFoundError(err)
}

func conflict(err error) error {
	return utils.NewClientError(err).SetCode(http.StatusConflict)
}

func forbiddenError(err error) error {
	return utils.NewAuthorizationError(err)
}

func (u *AdminUsecase) mapRoleError(err error) error {
	switch {
	case errors.Is(err, models.ErrRoleNotFound):
		return notFound(err)
	case errors.Is(err, models.ErrRoleNameTaken), errors.Is(err, models.ErrRoleInUse):
		return conflict(err)
	case errors.Is(err, models.ErrSystemRoleReadOnly):
		return forbiddenError(err)
	default:
		return err
	}
}

func (u *AdminUsecase) mapUserError(err error) error {
	if errors.Is(err, models.ErrUserNotFound) {
		return notFound(err)
	}

	return err
}

func toRoleResponse(role models.Role) models.RoleResponse {
	keys := permissionKeys(role)
	slices.Sort(keys)

	return models.RoleResponse{
		ID:          role.ID,
		Key:         role.Key,
		Name:        role.Name,
		Description: role.Description,
		IsSystem:    role.IsSystem,
		Permissions: keys,
		CreatedAt:   role.CreatedAt,
		UpdatedAt:   role.UpdatedAt,
	}
}

// validPermissionKeys removes duplicates and fails with 400 when a key is not in the permission catalog.
func (u *AdminUsecase) validPermissionKeys(ctx context.Context, keys []string) ([]string, error) {
	permissions, err := u.rolesRepo.ListPermissions(ctx)
	if err != nil {
		return nil, err
	}
	known := make(map[string]struct{}, len(permissions))
	for _, permission := range permissions {
		known[permission.Key] = struct{}{}
	}

	unique := make([]string, 0, len(keys))
	for _, key := range keys {
		if _, ok := known[key]; !ok {
			return nil, utils.NewClientError(fmt.Errorf("%w: %s", models.ErrUnknownPermission, key))
		}
		if !slices.Contains(unique, key) {
			unique = append(unique, key)
		}
	}

	return unique, nil
}

func (u *AdminUsecase) toUserResponse(ctx context.Context, user models.User) (*models.AdminUserResponse, error) {
	roles, err := u.rolesRepo.GetUserRoles(ctx, user.ID)
	if err != nil {
		return nil, err
	}

	summaries := make([]models.RoleSummary, 0, len(roles))
	for _, role := range roles {
		summaries = append(summaries, models.RoleSummary{ID: role.ID, Key: role.Key, Name: role.Name})
	}

	return &models.AdminUserResponse{
		ID:            user.ID,
		Email:         user.Email,
		FullName:      user.FullName,
		IsSystem:      user.IsSystem,
		EmailVerified: user.EmailVerifiedAt != nil,
		Suspended:     user.SuspendedAt != nil,
		Roles:         summaries,
		CreatedAt:     user.CreatedAt,
		UpdatedAt:     user.UpdatedAt,
	}, nil
}

// loadManagedUser returns the user for a write. The env-managed account is refused with 403: the environment
// would revert any change, so the API never makes one.
func (u *AdminUsecase) loadManagedUser(ctx context.Context, userID string) (*models.User, error) {
	user, err := u.usersRepo.GetByID(ctx, userID)
	if err != nil {
		return nil, u.mapUserError(err)
	}
	if user.IsSystem {
		return nil, forbiddenError(models.ErrManagedByEnvironment)
	}

	return user, nil
}

// ensureNotLastAdmin refuses (409) a change that would remove the admin role from, or suspend, the last active user
// holding it while no active superadmin exists, so the app can never end up with nobody able to administer it.
func (u *AdminUsecase) ensureNotLastAdmin(ctx context.Context, user *models.User, userRoles []models.Role) error {
	if user.SuspendedAt != nil {
		return nil
	}

	holdsAdmin := slices.ContainsFunc(userRoles, func(role models.Role) bool {
		return role.Key != nil && *role.Key == constants.ROLE_ADMIN
	})
	if !holdsAdmin {
		return nil
	}

	superadmin, err := u.usersRepo.GetSystemUser(ctx)
	if err != nil && !errors.Is(err, models.ErrUserNotFound) {
		return err
	}
	if err == nil && superadmin.SuspendedAt == nil {
		return nil
	}

	activeAdmins, err := u.rolesRepo.CountActiveHolders(ctx, constants.ROLE_ADMIN)
	if err != nil {
		return err
	}
	if activeAdmins <= 1 {
		return conflict(models.ErrLastAdmin)
	}

	return nil
}
