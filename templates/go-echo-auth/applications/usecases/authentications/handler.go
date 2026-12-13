package authentications

import (
	"context"
	"go-serviceboilerplate/commons/models"
	repositoryRolePermissions "go-serviceboilerplate/infrastructures/repositories/role_permissions"
	"go-serviceboilerplate/infrastructures/security"
)

type AuthenticationsUsecase struct {
	tokenManager *security.TokenManagerSecurity
	rolesRepo    *repositoryRolePermissions.RolePermissionsRepositories
}

func NewAuthenticationsUsecase(tokenManager *security.TokenManagerSecurity, rolesRepo *repositoryRolePermissions.RolePermissionsRepositories) *AuthenticationsUsecase {
	return &AuthenticationsUsecase{tokenManager, rolesRepo}
}

// VerifyAccessToken checks an access token (signature, algorithm, typ, iss, aud and expiry) and returns its claims.
// It returns models.ErrInvalidAccessToken, wrapped, when the token is not acceptable.
func (u *AuthenticationsUsecase) VerifyAccessToken(token string) (*models.AccessTokenClaims, error) {
	return u.tokenManager.VerifyAccessToken(token)
}

// GetUserAccess returns the permissions of the user, read from the database so that role changes and suspensions
// apply at once, and whether the user is suspended. It returns models.ErrUserNotFound when the user does not exist.
func (u *AuthenticationsUsecase) GetUserAccess(ctx context.Context, userID string) (*models.UserAccess, error) {
	return u.rolesRepo.GetUserAccess(ctx, userID)
}
