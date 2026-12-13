package users

import (
	"context"
	"errors"
	"fmt"
	"go-serviceboilerplate/commons/constants"
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/commons/utils"
	"go-serviceboilerplate/infrastructures/databases"
	"slices"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type UsersRepositories struct {
	dbInstances *databases.DatabaseInstance
}

func NewUsersRepositories(dbInstances *databases.DatabaseInstance) *UsersRepositories {
	return &UsersRepositories{dbInstances}
}

// Create inserts the user with its email normalised, and gives it the roles named by roleKeys, in one transaction.
// Without roleKeys the user gets the member role. It returns models.ErrEmailAlreadyRegistered when the email is
// taken (in any letter case) and an error when a role key does not exist.
func (r *UsersRepositories) Create(ctx context.Context, user *models.User, roleKeys ...string) error {
	if len(roleKeys) == 0 {
		roleKeys = []string{constants.ROLE_MEMBER}
	}
	roleKeys = slices.Compact(slices.Sorted(slices.Values(roleKeys)))
	user.Email = models.NormalizeEmail(user.Email)

	err := r.dbInstances.MainDB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Omit(clause.Associations).Create(user).Error; err != nil {
			return err
		}

		var roleIDs []string
		if err := tx.Model(&models.Role{}).Where("key IN ?", roleKeys).Pluck("id", &roleIDs).Error; err != nil {
			return err
		}
		if len(roleIDs) != len(roleKeys) {
			return fmt.Errorf("some of the roles %v do not exist", roleKeys)
		}

		userRoles := make([]models.UserRole, 0, len(roleIDs))
		for _, roleID := range roleIDs {
			userRoles = append(userRoles, models.UserRole{UserID: user.ID, RoleID: roleID})
		}

		return tx.Omit(clause.Associations).Create(&userRoles).Error
	})
	if err != nil {
		if r.isEmailConflict(ctx, err, user) {
			return models.ErrEmailAlreadyRegistered
		}

		return fmt.Errorf("users create %q: %w", user.Email, err)
	}

	return nil
}

// GetByID returns the user, or models.ErrUserNotFound.
func (r *UsersRepositories) GetByID(ctx context.Context, id string) (*models.User, error) {
	return r.first(ctx, "id = ?", id)
}

// GetByEmail returns the user with that email (any letter case), or models.ErrUserNotFound.
func (r *UsersRepositories) GetByEmail(ctx context.Context, email string) (*models.User, error) {
	return r.first(ctx, "email = ?", models.NormalizeEmail(email))
}

// GetSystemUser returns the env-managed superadmin (users.is_system), or models.ErrUserNotFound when none exists.
func (r *UsersRepositories) GetSystemUser(ctx context.Context) (*models.User, error) {
	return r.first(ctx, "is_system = ?", true)
}

// Update sets the given columns (column name to value) on the user. A new email is normalised. It returns
// models.ErrUserNotFound when the user does not exist and models.ErrEmailAlreadyRegistered when the new email is taken.
func (r *UsersRepositories) Update(ctx context.Context, id string, fields map[string]any) error {
	if len(fields) == 0 {
		return nil
	}

	if email, ok := fields["email"].(string); ok {
		fields["email"] = models.NormalizeEmail(email)
	}

	result := r.dbInstances.MainDB.WithContext(ctx).Model(&models.User{}).Where("id = ?", id).Updates(fields)
	if result.Error != nil {
		if errors.Is(result.Error, gorm.ErrDuplicatedKey) {
			return models.ErrEmailAlreadyRegistered
		}

		return fmt.Errorf("users update %q: %w", id, result.Error)
	}
	if result.RowsAffected == 0 {
		return models.ErrUserNotFound
	}

	return nil
}

// List returns one page of users matching the filters and sorters in queries, with the pagination metadata.
func (r *UsersRepositories) List(ctx context.Context, queries *models.Queries) ([]models.User, models.QueryListMetadata, error) {
	db := r.dbInstances.MainDB.WithContext(ctx)

	var total int64
	countQueries := &models.Queries{Filters: queries.Filters}
	if err := utils.GenerateQueries(db.Model(&models.User{}), countQueries, 0).Count(&total).Error; err != nil {
		return nil, models.QueryListMetadata{}, fmt.Errorf("users list count: %w", err)
	}

	var users []models.User
	if err := utils.GenerateQueries(db.Model(&models.User{}), queries, defaultListLimit).Find(&users).Error; err != nil {
		return nil, models.QueryListMetadata{}, fmt.Errorf("users list: %w", err)
	}

	return users, utils.GenerateQueryListMetadata(total, queries.Limit, queries.Page), nil
}
