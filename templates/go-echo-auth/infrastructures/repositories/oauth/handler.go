package oauth

import (
	"context"
	"errors"
	"fmt"
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/infrastructures/databases"
	"time"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type OAuthRepositories struct {
	dbInstances *databases.DatabaseInstance
}

func NewOAuthRepositories(dbInstances *databases.DatabaseInstance) *OAuthRepositories {
	return &OAuthRepositories{dbInstances}
}

// CreateCode stores an authorization code. Only its hash is stored, so code.CodeHash must already be hashed.
func (r *OAuthRepositories) CreateCode(ctx context.Context, code *models.OAuthAuthorizationCode) error {
	if err := r.dbInstances.MainDB.WithContext(ctx).Omit(clause.Associations).Create(code).Error; err != nil {
		return fmt.Errorf("oauth create code: %w", err)
	}

	return nil
}

// ConsumeCode marks the code used and returns it, in one UPDATE ... WHERE used_at IS NULL AND expires_at > now(), so
// two concurrent requests can never both consume it. It returns models.ErrAuthorizationCodeInvalid when the code
// is unknown, expired or already used.
func (r *OAuthRepositories) ConsumeCode(ctx context.Context, codeHash string) (*models.OAuthAuthorizationCode, error) {
	var code models.OAuthAuthorizationCode
	result := r.dbInstances.MainDB.WithContext(ctx).Model(&code).
		Clauses(clause.Returning{}).
		Where("code_hash = ? AND used_at IS NULL AND expires_at > now()", codeHash).
		Update("used_at", gorm.Expr("now()"))
	if result.Error != nil {
		return nil, fmt.Errorf("oauth consume code: %w", result.Error)
	}
	if result.RowsAffected == 0 {
		return nil, models.ErrAuthorizationCodeInvalid
	}

	return &code, nil
}

// CreateSession stores a session. session.RefreshTokenHash must already be hashed.
func (r *OAuthRepositories) CreateSession(ctx context.Context, session *models.OAuthSession) error {
	if session.LastUsedAt.IsZero() {
		session.LastUsedAt = time.Now()
	}

	if err := r.dbInstances.MainDB.WithContext(ctx).Omit(clause.Associations).Create(session).Error; err != nil {
		return fmt.Errorf("oauth create session: %w", err)
	}

	return nil
}

// GetSessionByRefreshHash returns the session whose current or previous refresh token hash matches. It returns
// models.ErrSessionNotFound when none does. The caller decides what a match on the previous hash means.
func (r *OAuthRepositories) GetSessionByRefreshHash(ctx context.Context, refreshHash string) (*models.OAuthSession, error) {
	var session models.OAuthSession
	err := r.dbInstances.MainDB.WithContext(ctx).
		Where("refresh_token_hash = ? OR previous_refresh_token_hash = ?", refreshHash, refreshHash).
		First(&session).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, models.ErrSessionNotFound
		}

		return nil, fmt.Errorf("oauth get session by refresh hash: %w", err)
	}

	return &session, nil
}

// RotateSession replaces the session's refresh token hash with newRefreshHash, moves the old one to
// previous_refresh_token_hash and extends expiry to newExpiresAt, as one compare-and-set UPDATE. presentedHash must
// be the current hash, or the previous one while it is still inside the grace window after the last rotation. It
// returns models.ErrSessionRotationRejected when the session is revoked or expired, or presentedHash no longer
// qualifies, e.g. because a concurrent refresh already rotated twice.
func (r *OAuthRepositories) RotateSession(ctx context.Context, sessionID, presentedHash, newRefreshHash string, newExpiresAt time.Time, grace time.Duration) error {
	result := r.dbInstances.MainDB.WithContext(ctx).Exec(`
		UPDATE oauth_sessions
		SET previous_refresh_token_hash = refresh_token_hash,
			refresh_token_hash = ?,
			rotated_at = now(),
			last_used_at = now(),
			expires_at = ?
		WHERE id = ?
			AND revoked_at IS NULL
			AND expires_at > now()
			AND (
				refresh_token_hash = ?
				OR (previous_refresh_token_hash = ? AND rotated_at > now() - make_interval(secs => ?))
			)`,
		newRefreshHash, newExpiresAt, sessionID, presentedHash, presentedHash, grace.Seconds())
	if result.Error != nil {
		return fmt.Errorf("oauth rotate session %q: %w", sessionID, result.Error)
	}
	if result.RowsAffected == 0 {
		return models.ErrSessionRotationRejected
	}

	return nil
}

// RevokeSession revokes one session. Revoking an already revoked or missing session is not an error.
func (r *OAuthRepositories) RevokeSession(ctx context.Context, sessionID string) error {
	err := r.dbInstances.MainDB.WithContext(ctx).Model(&models.OAuthSession{}).
		Where("id = ? AND revoked_at IS NULL", sessionID).
		Update("revoked_at", gorm.Expr("now()")).Error
	if err != nil {
		return fmt.Errorf("oauth revoke session %q: %w", sessionID, err)
	}

	return nil
}

// RevokeUserSessions revokes every active session of the user, except exceptSessionID when it is not empty. It
// returns how many sessions were revoked.
func (r *OAuthRepositories) RevokeUserSessions(ctx context.Context, userID, exceptSessionID string) (int64, error) {
	query := r.dbInstances.MainDB.WithContext(ctx).Model(&models.OAuthSession{}).
		Where("user_id = ? AND revoked_at IS NULL", userID)
	if exceptSessionID != "" {
		query = query.Where("id <> ?", exceptSessionID)
	}

	result := query.Update("revoked_at", gorm.Expr("now()"))
	if result.Error != nil {
		return 0, fmt.Errorf("oauth revoke user sessions %q: %w", userID, result.Error)
	}

	return result.RowsAffected, nil
}
