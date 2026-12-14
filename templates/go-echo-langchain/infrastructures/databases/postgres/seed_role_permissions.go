package postgres

import (
	"context"
	"fmt"
	"go-serviceboilerplate/commons/constants"
	"go-serviceboilerplate/commons/models"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// SeedRolePermissions is a Seeder that brings the permissions, roles and role_permissions tables in line with
// constants.PERMISSION_CATALOG and constants.SYSTEM_ROLES. It fails when the definitions are invalid or the sync fails.
func SeedRolePermissions(ctx context.Context, db *gorm.DB) error {
	return SyncRolePermissions(ctx, db, constants.PERMISSION_CATALOG, constants.SYSTEM_ROLES)
}

// SyncRolePermissions validates the definitions, then syncs the catalog and the system roles in one transaction.
// The code is the source of truth and the sync is idempotent. Custom roles are never touched, except losing a
// permission that was removed from the catalog.
func SyncRolePermissions(ctx context.Context, db *gorm.DB, catalog []models.PermissionDefinition, roles []models.SystemRoleDefinition) error {
	if err := constants.ValidateRoleDefinitions(catalog, roles); err != nil {
		return fmt.Errorf("invalid role permissions definition: %w", err)
	}

	return db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := SyncPermissionCatalog(tx, catalog); err != nil {
			return err
		}

		return SyncSystemRoles(tx, roles)
	})
}

// SyncPermissionCatalog upserts the catalog into the permissions table and deletes every permission that is no
// longer in it. The role_permissions rows of a deleted permission go with it (foreign key cascade), so every role
// holding it loses it. Call it inside a transaction together with SyncSystemRoles.
func SyncPermissionCatalog(tx *gorm.DB, catalog []models.PermissionDefinition) error {
	keys := make([]string, 0, len(catalog))
	permissions := make([]models.Permission, 0, len(catalog))
	for i, definition := range catalog {
		keys = append(keys, definition.Key)
		permissions = append(permissions, models.Permission{
			Key:         definition.Key,
			Resource:    definition.Resource,
			Category:    definition.Category,
			ScopeType:   definition.ScopeType,
			Name:        definition.Name,
			Description: definition.Description,
			SortOrder:   i,
		})
	}

	if len(permissions) > 0 {
		if err := tx.Clauses(clause.OnConflict{
			Columns:   []clause.Column{{Name: "key"}},
			DoUpdates: clause.AssignmentColumns([]string{"resource", "category", "scope_type", "name", "description", "sort_order", "updated_at"}),
		}).Create(&permissions).Error; err != nil {
			return fmt.Errorf("upsert permissions: %w", err)
		}
	}

	removed := tx.Model(&models.Permission{})
	if len(keys) > 0 {
		removed = removed.Where("key NOT IN ?", keys)
	} else {
		removed = removed.Where("1 = 1")
	}
	if err := removed.Delete(&models.Permission{}).Error; err != nil {
		return fmt.Errorf("delete removed permissions: %w", err)
	}

	return nil
}

// SyncSystemRoles upserts the system roles by key and resets each one's permissions to the code definition:
// permissions no longer granted are removed and new ones are added. Custom roles (key NULL) are not touched.
func SyncSystemRoles(tx *gorm.DB, roles []models.SystemRoleDefinition) error {
	for _, definition := range roles {
		key := definition.Key
		role := models.Role{
			ScopeType:   definition.ScopeType,
			Key:         &key,
			Name:        definition.Name,
			Description: definition.Description,
			IsSystem:    true,
		}

		if err := tx.Omit(clause.Associations).Clauses(clause.OnConflict{
			Columns:   []clause.Column{{Name: "scope_type"}, {Name: "key"}},
			DoUpdates: clause.AssignmentColumns([]string{"name", "description", "is_system", "updated_at"}),
		}).Create(&role).Error; err != nil {
			return fmt.Errorf("upsert role %s: %w", definition.Key, err)
		}

		var roleID string
		if err := tx.Model(&models.Role{}).Where("scope_type = ? AND key = ?", definition.ScopeType, definition.Key).Pluck("id", &roleID).Error; err != nil || roleID == "" {
			return fmt.Errorf("find role %s: %w", definition.Key, err)
		}

		revoked := tx.Where("role_id = ?", roleID)
		if len(definition.Permissions) > 0 {
			revoked = revoked.Where("permission_key NOT IN ?", definition.Permissions)
		}
		if err := revoked.Delete(&models.RolePermission{}).Error; err != nil {
			return fmt.Errorf("remove revoked permissions of role %s: %w", definition.Key, err)
		}

		if len(definition.Permissions) == 0 {
			continue
		}

		rolePermissions := make([]models.RolePermission, 0, len(definition.Permissions))
		for _, permissionKey := range definition.Permissions {
			rolePermissions = append(rolePermissions, models.RolePermission{RoleID: roleID, PermissionKey: permissionKey})
		}
		if err := tx.Omit(clause.Associations).Clauses(clause.OnConflict{DoNothing: true}).Create(&rolePermissions).Error; err != nil {
			return fmt.Errorf("grant permissions of role %s: %w", definition.Key, err)
		}
	}

	return nil
}
