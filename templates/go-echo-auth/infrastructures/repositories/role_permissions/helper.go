package role_permissions

import (
	"go-serviceboilerplate/commons/models"
)

func permissionRows(roleID string, permissionKeys []string) []models.RolePermission {
	rows := make([]models.RolePermission, 0, len(permissionKeys))
	for _, key := range permissionKeys {
		rows = append(rows, models.RolePermission{RoleID: roleID, PermissionKey: key})
	}

	return rows
}
