package role_permissions

import (
	"context"
	"errors"
	"fmt"
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/infrastructures/databases"
	"go-serviceboilerplate/infrastructures/databases/postgres"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type RolePermissionsRepositories struct {
	dbInstances *databases.DatabaseInstance
}

func NewRolePermissionsRepositories(dbInstances *databases.DatabaseInstance) *RolePermissionsRepositories {
	return &RolePermissionsRepositories{dbInstances}
}

// SyncCatalog upserts the permission catalog and deletes permissions that are no longer in it, together with the
// role_permissions rows that granted them.
func (r *RolePermissionsRepositories) SyncCatalog(ctx context.Context, catalog []models.PermissionDefinition) error {
	return r.dbInstances.MainDB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		return postgres.SyncPermissionCatalog(tx, catalog)
	})
}

// SyncSystemRoles upserts the system roles and resets their permissions to the given definitions. Custom roles are
// not touched. Run SyncCatalog first, so every granted permission exists.
func (r *RolePermissionsRepositories) SyncSystemRoles(ctx context.Context, roles []models.SystemRoleDefinition) error {
	return r.dbInstances.MainDB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		return postgres.SyncSystemRoles(tx, roles)
	})
}

// GetUserAccess loads, with one query, the union of the permissions of every role the user holds and whether the
// user is suspended. It returns models.ErrUserNotFound when the user does not exist.
func (r *RolePermissionsRepositories) GetUserAccess(ctx context.Context, userID string) (*models.UserAccess, error) {
	type accessRow struct {
		Suspended     bool
		PermissionKey *string
	}

	var rows []accessRow
	err := r.dbInstances.MainDB.WithContext(ctx).Raw(`
		SELECT u.suspended_at IS NOT NULL AS suspended, rp.permission_key
		FROM users u
		LEFT JOIN user_roles ur ON ur.user_id = u.id
		LEFT JOIN role_permissions rp ON rp.role_id = ur.role_id
		WHERE u.id = ?`, userID).Scan(&rows).Error
	if err != nil {
		return nil, fmt.Errorf("role permissions get user access %q: %w", userID, err)
	}
	if len(rows) == 0 {
		return nil, models.ErrUserNotFound
	}

	access := &models.UserAccess{Permissions: models.PermissionSet{}, Suspended: rows[0].Suspended}
	for _, row := range rows {
		if row.PermissionKey != nil {
			access.Permissions[*row.PermissionKey] = struct{}{}
		}
	}

	return access, nil
}

// ListPermissions returns the permission catalog as stored, in catalog order.
func (r *RolePermissionsRepositories) ListPermissions(ctx context.Context) ([]models.Permission, error) {
	var permissions []models.Permission
	if err := r.dbInstances.MainDB.WithContext(ctx).Order("sort_order ASC").Find(&permissions).Error; err != nil {
		return nil, fmt.Errorf("role permissions list permissions: %w", err)
	}

	return permissions, nil
}

// ListRoles returns every role with its permissions, system roles first, then by name.
func (r *RolePermissionsRepositories) ListRoles(ctx context.Context) ([]models.Role, error) {
	var roles []models.Role
	err := r.dbInstances.MainDB.WithContext(ctx).Preload("Permissions").Order("is_system DESC, name ASC").Find(&roles).Error
	if err != nil {
		return nil, fmt.Errorf("role permissions list roles: %w", err)
	}

	return roles, nil
}

// GetRole returns the role with its permissions, or models.ErrRoleNotFound.
func (r *RolePermissionsRepositories) GetRole(ctx context.Context, roleID string) (*models.Role, error) {
	var role models.Role
	if err := r.dbInstances.MainDB.WithContext(ctx).Preload("Permissions").First(&role, "id = ?", roleID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, models.ErrRoleNotFound
		}

		return nil, fmt.Errorf("role permissions get role %q: %w", roleID, err)
	}

	return &role, nil
}

// GetRolesByIDs returns the roles with those IDs, with their permissions. IDs that do not exist are left out.
func (r *RolePermissionsRepositories) GetRolesByIDs(ctx context.Context, roleIDs []string) ([]models.Role, error) {
	var roles []models.Role
	if len(roleIDs) == 0 {
		return roles, nil
	}

	if err := r.dbInstances.MainDB.WithContext(ctx).Preload("Permissions").Where("id IN ?", roleIDs).Find(&roles).Error; err != nil {
		return nil, fmt.Errorf("role permissions get roles by ids: %w", err)
	}

	return roles, nil
}

// GetRoleByKey returns the system role with that key, or models.ErrRoleNotFound.
func (r *RolePermissionsRepositories) GetRoleByKey(ctx context.Context, key string) (*models.Role, error) {
	var role models.Role
	if err := r.dbInstances.MainDB.WithContext(ctx).Preload("Permissions").First(&role, "key = ?", key).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, models.ErrRoleNotFound
		}

		return nil, fmt.Errorf("role permissions get role by key %q: %w", key, err)
	}

	return &role, nil
}

// CreateRole inserts a custom role together with its permissions, in one transaction. It returns
// models.ErrRoleNameTaken when the name is used.
func (r *RolePermissionsRepositories) CreateRole(ctx context.Context, role *models.Role, permissionKeys []string) error {
	err := r.dbInstances.MainDB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Omit(clause.Associations).Create(role).Error; err != nil {
			return err
		}
		if len(permissionKeys) == 0 {
			return nil
		}

		return tx.Omit(clause.Associations).Create(permissionRows(role.ID, permissionKeys)).Error
	})
	if errors.Is(err, gorm.ErrDuplicatedKey) {
		return models.ErrRoleNameTaken
	}
	if err != nil {
		return fmt.Errorf("role permissions create role %q: %w", role.Name, err)
	}

	return nil
}

// UpdateRole sets the given columns (name, description, updated_by) on the role and, when permissionKeys is not nil,
// replaces its permissions, in one transaction. It returns models.ErrRoleNotFound or models.ErrRoleNameTaken.
func (r *RolePermissionsRepositories) UpdateRole(ctx context.Context, roleID string, fields map[string]any, permissionKeys *[]string) error {
	err := r.dbInstances.MainDB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		result := tx.Model(&models.Role{}).Where("id = ?", roleID).Updates(fields)
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected == 0 {
			return models.ErrRoleNotFound
		}
		if permissionKeys == nil {
			return nil
		}

		if err := tx.Where("role_id = ?", roleID).Delete(&models.RolePermission{}).Error; err != nil {
			return err
		}
		if len(*permissionKeys) == 0 {
			return nil
		}

		return tx.Omit(clause.Associations).Create(permissionRows(roleID, *permissionKeys)).Error
	})
	if errors.Is(err, models.ErrRoleNotFound) {
		return err
	}
	if errors.Is(err, gorm.ErrDuplicatedKey) {
		return models.ErrRoleNameTaken
	}
	if err != nil {
		return fmt.Errorf("role permissions update role %q: %w", roleID, err)
	}

	return nil
}

// DeleteRole deletes a role and its permissions. It returns models.ErrRoleNotFound, or models.ErrRoleInUse when a
// user still holds the role (the user_roles foreign key restricts the delete).
func (r *RolePermissionsRepositories) DeleteRole(ctx context.Context, roleID string) error {
	result := r.dbInstances.MainDB.WithContext(ctx).Where("id = ?", roleID).Delete(&models.Role{})
	if errors.Is(result.Error, gorm.ErrForeignKeyViolated) {
		return models.ErrRoleInUse
	}
	if result.Error != nil {
		return fmt.Errorf("role permissions delete role %q: %w", roleID, result.Error)
	}
	if result.RowsAffected == 0 {
		return models.ErrRoleNotFound
	}

	return nil
}

// CountRoleHolders returns how many users hold the role.
func (r *RolePermissionsRepositories) CountRoleHolders(ctx context.Context, roleID string) (int64, error) {
	var count int64
	if err := r.dbInstances.MainDB.WithContext(ctx).Model(&models.UserRole{}).Where("role_id = ?", roleID).Count(&count).Error; err != nil {
		return 0, fmt.Errorf("role permissions count holders of %q: %w", roleID, err)
	}

	return count, nil
}

// CountActiveHolders returns how many users that are not suspended hold the system role with that key.
func (r *RolePermissionsRepositories) CountActiveHolders(ctx context.Context, roleKey string) (int64, error) {
	var count int64
	err := r.dbInstances.MainDB.WithContext(ctx).Raw(`
		SELECT COUNT(*)
		FROM user_roles ur
		JOIN roles r ON r.id = ur.role_id
		JOIN users u ON u.id = ur.user_id
		WHERE r.key = ? AND u.suspended_at IS NULL`, roleKey).Scan(&count).Error
	if err != nil {
		return 0, fmt.Errorf("role permissions count active holders of %q: %w", roleKey, err)
	}

	return count, nil
}

// GetUserRoles returns the roles the user holds, with their permissions, system roles first then by name.
func (r *RolePermissionsRepositories) GetUserRoles(ctx context.Context, userID string) ([]models.Role, error) {
	var roles []models.Role
	err := r.dbInstances.MainDB.WithContext(ctx).Preload("Permissions").
		Joins("JOIN user_roles ur ON ur.role_id = roles.id").
		Where("ur.user_id = ?", userID).
		Order("roles.is_system DESC, roles.name ASC").Find(&roles).Error
	if err != nil {
		return nil, fmt.Errorf("role permissions get roles of user %q: %w", userID, err)
	}

	return roles, nil
}

// ReplaceUserRoles makes roleIDs the exact role set of the user, in one transaction: roles not listed are removed,
// new ones are added with createdBy, and roles the user already holds keep their original created_by.
func (r *RolePermissionsRepositories) ReplaceUserRoles(ctx context.Context, userID string, roleIDs []string, createdBy *string) error {
	err := r.dbInstances.MainDB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		removal := tx.Where("user_id = ?", userID)
		if len(roleIDs) > 0 {
			removal = removal.Where("role_id NOT IN ?", roleIDs)
		}
		if err := removal.Delete(&models.UserRole{}).Error; err != nil {
			return err
		}

		rows := make([]models.UserRole, 0, len(roleIDs))
		for _, roleID := range roleIDs {
			rows = append(rows, models.UserRole{UserID: userID, RoleID: roleID, CreatedBy: createdBy})
		}
		if len(rows) == 0 {
			return nil
		}

		return tx.Omit(clause.Associations).Clauses(clause.OnConflict{DoNothing: true}).Create(&rows).Error
	})
	if err != nil {
		return fmt.Errorf("role permissions replace roles of user %q: %w", userID, err)
	}

	return nil
}

// AddUserRoleByKey gives the user the system role with that key. Holding it already is not an error.
func (r *RolePermissionsRepositories) AddUserRoleByKey(ctx context.Context, userID, roleKey string) error {
	role, err := r.GetRoleByKey(ctx, roleKey)
	if err != nil {
		return err
	}

	err = r.dbInstances.MainDB.WithContext(ctx).Omit(clause.Associations).Clauses(clause.OnConflict{DoNothing: true}).
		Create(&models.UserRole{UserID: userID, RoleID: role.ID}).Error
	if err != nil {
		return fmt.Errorf("role permissions add role %q to user %q: %w", roleKey, userID, err)
	}

	return nil
}
