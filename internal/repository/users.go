package repository

import (
	"context"
	"crypto/rand"
	"fmt"

	"gorm.io/gorm"

	"github.com/jwhumphries/lilt/internal/model"
)

const webAuthnIDBytes = 64

// UserUpdate holds the profile fields to change; nil leaves a field alone.
type UserUpdate struct {
	DisplayName *string
	// Email changes at once and becomes unverified. The current email leaves
	// it verified and cancels a change that waits for its link.
	Email *string
	// VerifyToken changes the email to VerifyToken.Email once it is opened.
	VerifyToken *model.EmailToken
}

// CreateUser stores a user who signs in with a password. The email starts
// unverified. It returns ErrConflict if the email is taken and ErrSignupsClosed
// when no account can be made now.
func (r *Repo) CreateUser(ctx context.Context, email, displayName, passwordHash string) (model.User, error) {
	user := newUser(email, displayName)
	user.PasswordHash = &passwordHash
	err := r.transaction(ctx, func(tx *gorm.DB) error {
		return r.signUp(tx, &user)
	})
	if err != nil {
		return model.User{}, fmt.Errorf("create user: %w", err)
	}
	return user, nil
}

// CreateUserWithIdentity stores a user who signs in through a provider that
// has verified identity.Email. It returns ErrConflict if the email or the
// provider account is taken and ErrSignupsClosed when no account can be made now.
func (r *Repo) CreateUserWithIdentity(ctx context.Context, displayName string, identity model.Identity) (model.User, error) {
	user := newUser(identity.Email, displayName)
	verifiedAt := now()
	user.EmailVerifiedAt = &verifiedAt
	err := r.transaction(ctx, func(tx *gorm.DB) error {
		if err := r.signUp(tx, &user); err != nil {
			return err
		}
		return linkIdentity(tx, user.ID, &identity)
	})
	if err != nil {
		return model.User{}, fmt.Errorf("create user with identity: %w", err)
	}
	return user, nil
}

// UserByID returns a user, or ErrNotFound.
func (r *Repo) UserByID(ctx context.Context, id uint) (model.User, error) {
	user, err := userByID(r.db.WithContext(ctx), id)
	if err != nil {
		return model.User{}, fmt.Errorf("get user: %w", err)
	}
	return user, nil
}

// UserByEmail returns the user with that email, verified or not, or
// ErrNotFound.
func (r *Repo) UserByEmail(ctx context.Context, email string) (model.User, error) {
	var user model.User
	if err := r.db.WithContext(ctx).Where("email = ?", NormalizeEmail(email)).First(&user).Error; err != nil {
		return model.User{}, fmt.Errorf("get user by email: %w", mapError(err))
	}
	return user, nil
}

// UpdateUser changes a user's profile. It returns ErrConflict if the new email
// is taken, also when the change waits for its link.
func (r *Repo) UpdateUser(ctx context.Context, id uint, update UserUpdate) (model.User, error) {
	var user model.User
	err := r.transaction(ctx, func(tx *gorm.DB) error {
		var err error
		if user, err = userByID(tx, id); err != nil {
			return err
		}
		if update.DisplayName != nil {
			user.DisplayName = *update.DisplayName
		}
		if update.Email != nil {
			stale := verifyTokens(tx, id)
			if email := NormalizeEmail(*update.Email); email == user.Email {
				stale = stale.Where("email <> ?", email)
			} else {
				user.Email = email
				user.EmailVerifiedAt = nil
			}
			if err := stale.Delete(&model.EmailToken{}).Error; err != nil {
				return err
			}
		}
		if update.VerifyToken != nil {
			if err := holdEmail(tx, id, *update.VerifyToken); err != nil {
				return err
			}
		}
		return mapError(tx.Select("DisplayName", "Email", "EmailVerifiedAt", "UpdatedAt").Updates(&user).Error)
	})
	if err != nil {
		return model.User{}, fmt.Errorf("update user: %w", err)
	}
	return user, nil
}

// DeleteUser removes a user and everything they own.
func (r *Repo) DeleteUser(ctx context.Context, id uint) error {
	if err := affected(r.db.WithContext(ctx).Delete(&model.User{}, id)); err != nil {
		return fmt.Errorf("delete user: %w", err)
	}
	return nil
}

// SetPassword sets or replaces a password, ends every session except
// keepSessionID (0 keeps none) and cancels reset links and email changes, which
// someone else may have asked for.
func (r *Repo) SetPassword(ctx context.Context, userID uint, passwordHash string, keepSessionID uint) error {
	err := r.transaction(ctx, func(tx *gorm.DB) error {
		return setPassword(tx, userID, passwordHash, keepSessionID)
	})
	if err != nil {
		return fmt.Errorf("set password: %w", err)
	}
	return nil
}

// ResetPassword uses up a reset token, sets the password and ends every
// session. The token proves who owns the email, so if that was unverified,
// every other way in may be someone else's: they go, and it becomes verified.
// It returns ErrNotFound if the token is not valid or was sent to an address
// the user no longer has.
func (r *Repo) ResetPassword(ctx context.Context, tokenHash, passwordHash string) error {
	err := r.transaction(ctx, func(tx *gorm.DB) error {
		token, err := consumeEmailToken(tx, tokenHash, model.PurposeReset)
		if err != nil {
			return err
		}
		user, err := userByID(tx, token.UserID)
		if err != nil {
			return err
		}
		if user.Email != token.Email {
			return ErrNotFound
		}
		if user.EmailVerifiedAt == nil {
			if err := deleteLogins(tx, user.ID); err != nil {
				return err
			}
			if err := setVerifiedEmail(tx, user.ID, user.Email); err != nil {
				return err
			}
		}
		return setPassword(tx, user.ID, passwordHash, 0)
	})
	if err != nil {
		return fmt.Errorf("reset password: %w", err)
	}
	return nil
}

// VerifyEmail uses up a verification token and makes the address it was sent to
// the user's verified email. It returns ErrNotFound if the token is not valid,
// and ErrConflict if someone else has taken the address.
func (r *Repo) VerifyEmail(ctx context.Context, tokenHash string) error {
	err := r.transaction(ctx, func(tx *gorm.DB) error {
		token, err := consumeEmailToken(tx, tokenHash, model.PurposeVerify)
		if err != nil {
			return err
		}
		return setVerifiedEmail(tx, token.UserID, token.Email)
	})
	if err != nil {
		return fmt.Errorf("verify email: %w", err)
	}
	return nil
}

func newUser(email, displayName string) model.User {
	webAuthnID := make([]byte, webAuthnIDBytes)
	_, _ = rand.Read(webAuthnID)
	return model.User{Email: NormalizeEmail(email), DisplayName: displayName, WebAuthnID: webAuthnID}
}

func userByID(db *gorm.DB, id uint) (model.User, error) {
	var user model.User
	err := db.Where("id = ?", id).First(&user).Error
	return user, mapError(err)
}

func holdEmail(tx *gorm.DB, userID uint, token model.EmailToken) error {
	token.UserID, token.Purpose = userID, model.PurposeVerify
	if err := createEmailToken(tx, &token); err != nil {
		return err
	}
	var taken int64
	err := tx.Model(&model.User{}).Where("email = ? AND id <> ?", token.Email, userID).Count(&taken).Error
	if err == nil && taken > 0 {
		return ErrConflict
	}
	return err
}

func setVerifiedEmail(tx *gorm.DB, userID uint, email string) error {
	return affected(tx.Model(&model.User{}).Where("id = ?", userID).
		Updates(map[string]any{"email": email, "email_verified_at": now()}))
}

func setPassword(tx *gorm.DB, userID uint, passwordHash string, keepSessionID uint) error {
	if err := affected(tx.Model(&model.User{}).Where("id = ?", userID).
		Update("password_hash", passwordHash)); err != nil {
		return err
	}
	if err := tx.Where("user_id = ? AND purpose = ?", userID, model.PurposeReset).
		Delete(&model.EmailToken{}).Error; err != nil {
		return err
	}
	if err := verifyTokens(tx, userID).Where("email <> (SELECT email FROM users WHERE id = ?)", userID).
		Delete(&model.EmailToken{}).Error; err != nil {
		return err
	}
	return deleteUserSessions(tx, userID, keepSessionID)
}
