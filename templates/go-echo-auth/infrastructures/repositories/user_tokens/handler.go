package user_tokens

import (
	"context"
	"fmt"
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/infrastructures/databases"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type UserTokensRepositories struct {
	dbInstances *databases.DatabaseInstance
}

func NewUserTokensRepositories(dbInstances *databases.DatabaseInstance) *UserTokensRepositories {
	return &UserTokensRepositories{dbInstances}
}

// Create stores a verification or reset token and invalidates the user's older unused tokens of the same purpose,
// in one transaction, so only the newest link works. token.TokenHash must already be hashed.
func (r *UserTokensRepositories) Create(ctx context.Context, token *models.UserToken) error {
	err := r.dbInstances.MainDB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		err := tx.Model(&models.UserToken{}).
			Where("user_id = ? AND purpose = ? AND used_at IS NULL", token.UserID, token.Purpose).
			Update("used_at", gorm.Expr("now()")).Error
		if err != nil {
			return err
		}

		return tx.Omit(clause.Associations).Create(token).Error
	})
	if err != nil {
		return fmt.Errorf("user tokens create %q: %w", token.Purpose, err)
	}

	return nil
}

// Consume marks the token used and returns it, in one UPDATE, so a token can be used only once even from
// concurrent requests. It returns models.ErrUserTokenInvalid when the token is unknown, expired, already used or
// was issued for another purpose.
func (r *UserTokensRepositories) Consume(ctx context.Context, tokenHash, purpose string) (*models.UserToken, error) {
	var token models.UserToken
	result := r.dbInstances.MainDB.WithContext(ctx).Model(&token).
		Clauses(clause.Returning{}).
		Where("token_hash = ? AND purpose = ? AND used_at IS NULL AND expires_at > now()", tokenHash, purpose).
		Update("used_at", gorm.Expr("now()"))
	if result.Error != nil {
		return nil, fmt.Errorf("user tokens consume %q: %w", purpose, result.Error)
	}
	if result.RowsAffected == 0 {
		return nil, models.ErrUserTokenInvalid
	}

	return &token, nil
}
