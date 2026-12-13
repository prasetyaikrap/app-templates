package users

import (
	"context"
	"errors"
	"fmt"
	"go-serviceboilerplate/commons/models"

	"gorm.io/gorm"
)

// isEmailConflict reports whether a unique violation from inserting user was caused by its email. For a regular user
// it always is, because the single is_system row rule only applies to the system user. For the system user the
// cause is told by checking whether the email is taken, as GORM's error translation drops the constraint name.
func (r *UsersRepositories) isEmailConflict(ctx context.Context, err error, user *models.User) bool {
	if !errors.Is(err, gorm.ErrDuplicatedKey) {
		return false
	}
	if !user.IsSystem {
		return true
	}

	var taken int64
	r.dbInstances.MainDB.WithContext(ctx).Model(&models.User{}).Where("email = ?", user.Email).Count(&taken)

	return taken > 0
}

func (r *UsersRepositories) first(ctx context.Context, query string, arg any) (*models.User, error) {
	var user models.User
	if err := r.dbInstances.MainDB.WithContext(ctx).Where(query, arg).First(&user).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, models.ErrUserNotFound
		}

		return nil, fmt.Errorf("users get by %q: %w", query, err)
	}

	return &user, nil
}
