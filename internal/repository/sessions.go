package repository

import (
	"context"
	"fmt"
	"time"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/jwhumphries/lilt/internal/model"
)

// CreateSession stores a session.
func (r *Repo) CreateSession(ctx context.Context, session model.Session) (model.Session, error) {
	session.ExpiresAt = session.ExpiresAt.UTC()
	if err := create(r.db.WithContext(ctx), &session); err != nil {
		return model.Session{}, fmt.Errorf("create session: %w", err)
	}
	return session, nil
}

// SessionByTokenHash returns an unexpired session with its user, or
// ErrNotFound.
func (r *Repo) SessionByTokenHash(ctx context.Context, tokenHash string) (model.Session, error) {
	var session model.Session
	err := r.db.WithContext(ctx).Joins("User").
		Where("sessions.token_hash = ? AND sessions.expires_at > ?", tokenHash, now()).
		First(&session).Error
	if err != nil {
		return model.Session{}, fmt.Errorf("get session: %w", mapError(err))
	}
	return session, nil
}

// ExtendSession moves a session's expiry.
func (r *Repo) ExtendSession(ctx context.Context, id uint, expiresAt time.Time) error {
	err := affected(r.db.WithContext(ctx).Model(&model.Session{}).Where("id = ?", id).
		Update("expires_at", expiresAt.UTC()))
	if err != nil {
		return fmt.Errorf("extend session: %w", err)
	}
	return nil
}

// DeleteSession ends a session. Ending one that is gone is not an error.
func (r *Repo) DeleteSession(ctx context.Context, id uint) error {
	if err := r.db.WithContext(ctx).Where("id = ?", id).Delete(&model.Session{}).Error; err != nil {
		return fmt.Errorf("delete session: %w", err)
	}
	return nil
}

// DeleteUserSessions ends a user's sessions except keepSessionID; 0 keeps none.
func (r *Repo) DeleteUserSessions(ctx context.Context, userID, keepSessionID uint) error {
	if err := deleteUserSessions(r.db.WithContext(ctx), userID, keepSessionID); err != nil {
		return fmt.Errorf("delete user sessions: %w", err)
	}
	return nil
}

// CreateEmailToken stores a token about to be mailed to token.Email. A verify
// token replaces the user's earlier ones.
func (r *Repo) CreateEmailToken(ctx context.Context, token model.EmailToken) (model.EmailToken, error) {
	err := r.transaction(ctx, func(tx *gorm.DB) error {
		return createEmailToken(tx, &token)
	})
	if err != nil {
		return model.EmailToken{}, fmt.Errorf("create email token: %w", err)
	}
	return token, nil
}

// ConsumeEmailToken uses up a token. It returns ErrNotFound if the token is
// unknown, expired, used or for another purpose. VerifyEmail and ResetPassword
// also do what the token is for, in the same transaction.
func (r *Repo) ConsumeEmailToken(ctx context.Context, tokenHash string, purpose model.EmailPurpose) (model.EmailToken, error) {
	token, err := consumeEmailToken(r.db.WithContext(ctx), tokenHash, purpose)
	if err != nil {
		return model.EmailToken{}, fmt.Errorf("consume email token: %w", err)
	}
	return token, nil
}

// CreateCeremony stores the server's half of a passkey exchange. It clears out
// expired ones, since anyone can start a sign-in and leave it.
func (r *Repo) CreateCeremony(ctx context.Context, ceremony model.Ceremony) (model.Ceremony, error) {
	ceremony.ExpiresAt = ceremony.ExpiresAt.UTC()
	err := r.transaction(ctx, func(tx *gorm.DB) error {
		if err := deleteExpiredCeremonies(tx); err != nil {
			return err
		}
		return create(tx, &ceremony)
	})
	if err != nil {
		return model.Ceremony{}, fmt.Errorf("create ceremony: %w", err)
	}
	return ceremony, nil
}

// ConsumeCeremony removes and returns an unexpired ceremony, or ErrNotFound.
func (r *Repo) ConsumeCeremony(ctx context.Context, tokenHash string) (model.Ceremony, error) {
	var ceremony model.Ceremony
	err := affected(r.db.WithContext(ctx).Clauses(clause.Returning{}).
		Where("token_hash = ? AND expires_at > ?", tokenHash, now()).Delete(&ceremony))
	if err != nil {
		return model.Ceremony{}, fmt.Errorf("consume ceremony: %w", err)
	}
	return ceremony, nil
}

const userDaysKept = 400

// PurgeExpired deletes sessions, email tokens and ceremonies that can no
// longer be used, and old active days.
func (r *Repo) PurgeExpired(ctx context.Context) error {
	err := r.transaction(ctx, func(tx *gorm.DB) error {
		at := now()
		if err := tx.Where("expires_at <= ?", at).Delete(&model.Session{}).Error; err != nil {
			return err
		}
		if err := tx.Where("expires_at <= ? OR used_at IS NOT NULL", at).Delete(&model.EmailToken{}).Error; err != nil {
			return err
		}
		if err := tx.Where("day < ?", daysAgo(userDaysKept)).Delete(&model.UserDay{}).Error; err != nil {
			return err
		}
		return deleteExpiredCeremonies(tx)
	})
	if err != nil {
		return fmt.Errorf("purge expired rows: %w", err)
	}
	return nil
}

func deleteExpiredCeremonies(tx *gorm.DB) error {
	return tx.Where("expires_at <= ?", now()).Delete(&model.Ceremony{}).Error
}

func createEmailToken(tx *gorm.DB, token *model.EmailToken) error {
	token.Email = NormalizeEmail(token.Email)
	token.ExpiresAt = token.ExpiresAt.UTC()
	if token.Purpose == model.PurposeVerify {
		if err := verifyTokens(tx, token.UserID).Delete(&model.EmailToken{}).Error; err != nil {
			return err
		}
	}
	return create(tx, token)
}

func verifyTokens(tx *gorm.DB, userID uint) *gorm.DB {
	return tx.Where("user_id = ? AND purpose = ?", userID, model.PurposeVerify)
}

func consumeEmailToken(db *gorm.DB, tokenHash string, purpose model.EmailPurpose) (model.EmailToken, error) {
	var token model.EmailToken
	at := now()
	err := affected(db.Model(&token).Clauses(clause.Returning{}).
		Where("token_hash = ? AND purpose = ? AND used_at IS NULL AND expires_at > ?", tokenHash, purpose, at).
		Update("used_at", at))
	return token, err
}

func deleteUserSessions(db *gorm.DB, userID, keepSessionID uint) error {
	return db.Where("user_id = ? AND id <> ?", userID, keepSessionID).Delete(&model.Session{}).Error
}
