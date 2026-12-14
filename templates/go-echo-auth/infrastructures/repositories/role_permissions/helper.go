package role_permissions

import (
	"context"
	"errors"
	"fmt"
	"go-serviceboilerplate/commons/constants"
	"go-serviceboilerplate/commons/models"

	"gorm.io/gorm"
)

func permissionRows(roleID string, permissionKeys []string) []models.RolePermission {
	rows := make([]models.RolePermission, 0, len(permissionKeys))
	for _, key := range permissionKeys {
		rows = append(rows, models.RolePermission{RoleID: roleID, PermissionKey: key})
	}

	return rows
}

// getRoleByKey returns the system role with that key, or models.ErrRoleNotFound.
func (r *RolePermissionsRepositories) getRoleByKey(ctx context.Context, key string) (*models.Role, error) {
	var role models.Role
	if err := r.dbInstances.MainDB.WithContext(ctx).Preload("Permissions").First(&role, "scope_type = ? AND key = ?", constants.SCOPE_GLOBAL, key).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, models.ErrRoleNotFound
		}

		return nil, fmt.Errorf("role permissions get role by key %q: %w", key, err)
	}

	return &role, nil
}
