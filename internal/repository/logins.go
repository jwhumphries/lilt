package repository

import (
	"context"
	"fmt"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/jwhumphries/lilt/internal/model"
)

// MaxPasskeys is how many passkeys one user can have.
const MaxPasskeys = 20

// IdentityBySubject returns a provider account with its user, or ErrNotFound.
func (r *Repo) IdentityBySubject(ctx context.Context, provider, subject string) (model.Identity, error) {
	var identity model.Identity
	err := r.db.WithContext(ctx).Joins("User").
		Where("identities.provider = ? AND identities.subject = ?", provider, subject).
		First(&identity).Error
	if err != nil {
		return model.Identity{}, fmt.Errorf("get identity: %w", mapError(err))
	}
	return identity, nil
}

// ListIdentities returns a user's provider accounts, oldest first.
func (r *Repo) ListIdentities(ctx context.Context, userID uint) ([]model.Identity, error) {
	identities := []model.Identity{}
	if err := r.db.WithContext(ctx).Where("user_id = ?", userID).Order("id").Find(&identities).Error; err != nil {
		return nil, fmt.Errorf("list identities: %w", err)
	}
	return identities, nil
}

// LinkIdentity adds a provider account to a user. It returns ErrConflict if
// the account is already linked to anyone.
func (r *Repo) LinkIdentity(ctx context.Context, userID uint, identity model.Identity) (model.Identity, error) {
	if err := linkIdentity(r.db.WithContext(ctx), userID, &identity); err != nil {
		return model.Identity{}, fmt.Errorf("link identity: %w", err)
	}
	return identity, nil
}

// ClaimUser gives an account with an unverified email to the person whose
// provider has verified that email. Every way in that existed before goes:
// password, passkeys, other identities, sessions and pending tokens. It
// returns ErrConflict if the email no longer matches or is now verified, or if
// the provider account is linked elsewhere.
func (r *Repo) ClaimUser(ctx context.Context, userID uint, identity model.Identity) (model.User, error) {
	var user model.User
	err := r.transaction(ctx, func(tx *gorm.DB) error {
		var err error
		if user, err = userByID(tx, userID); err != nil {
			return err
		}
		if user.EmailVerifiedAt != nil || user.Email != NormalizeEmail(identity.Email) {
			return ErrConflict
		}
		if err := deleteLogins(tx, userID); err != nil {
			return err
		}
		verifiedAt := now()
		user.PasswordHash = nil
		user.EmailVerifiedAt = &verifiedAt
		if err := tx.Select("PasswordHash", "EmailVerifiedAt", "UpdatedAt").Updates(&user).Error; err != nil {
			return err
		}
		return linkIdentity(tx, userID, &identity)
	})
	if err != nil {
		return model.User{}, fmt.Errorf("claim user: %w", err)
	}
	return user, nil
}

// UnlinkIdentity removes a provider account, or returns ErrLastLogin.
func (r *Repo) UnlinkIdentity(ctx context.Context, userID, id uint) error {
	if err := r.deleteLogin(ctx, userID, id, &model.Identity{}); err != nil {
		return fmt.Errorf("unlink identity: %w", err)
	}
	return nil
}

// AddPasskey stores a passkey for passkey.UserID. It returns ErrConflict if
// the credential is already registered, and ErrPasskeyLimit if the user has
// too many.
func (r *Repo) AddPasskey(ctx context.Context, passkey model.Passkey) (model.Passkey, error) {
	err := r.transaction(ctx, func(tx *gorm.DB) error {
		var count int64
		if err := tx.Model(&model.Passkey{}).Where("user_id = ?", passkey.UserID).Count(&count).Error; err != nil {
			return err
		}
		if count >= MaxPasskeys {
			return ErrPasskeyLimit
		}
		return create(tx, &passkey)
	})
	if err != nil {
		return model.Passkey{}, fmt.Errorf("add passkey: %w", err)
	}
	return passkey, nil
}

// ListPasskeys returns a user's passkeys, oldest first.
func (r *Repo) ListPasskeys(ctx context.Context, userID uint) ([]model.Passkey, error) {
	passkeys := []model.Passkey{}
	if err := r.db.WithContext(ctx).Where("user_id = ?", userID).Order("id").Find(&passkeys).Error; err != nil {
		return nil, fmt.Errorf("list passkeys: %w", err)
	}
	return passkeys, nil
}

// UserByPasskeyHandle returns the user whose authenticators know them by
// handle, with their passkeys, or ErrNotFound.
func (r *Repo) UserByPasskeyHandle(ctx context.Context, handle []byte) (model.User, []model.Passkey, error) {
	var user model.User
	if err := r.db.WithContext(ctx).Where("webauthn_id = ?", handle).First(&user).Error; err != nil {
		return model.User{}, nil, fmt.Errorf("get user by passkey handle: %w", mapError(err))
	}
	passkeys, err := r.ListPasskeys(ctx, user.ID)
	if err != nil {
		return model.User{}, nil, err
	}
	return user, passkeys, nil
}

// PasskeyByCredentialID returns a passkey with its user, or ErrNotFound.
func (r *Repo) PasskeyByCredentialID(ctx context.Context, credentialID []byte) (model.Passkey, error) {
	var passkey model.Passkey
	err := r.db.WithContext(ctx).Joins("User").
		Where("passkeys.credential_id = ?", credentialID).First(&passkey).Error
	if err != nil {
		return model.Passkey{}, fmt.Errorf("get passkey: %w", mapError(err))
	}
	return passkey, nil
}

// RenamePasskey changes a passkey's name.
func (r *Repo) RenamePasskey(ctx context.Context, userID, id uint, name string) (model.Passkey, error) {
	var passkey model.Passkey
	err := affected(r.db.WithContext(ctx).Model(&passkey).Clauses(clause.Returning{}).
		Where("id = ? AND user_id = ?", id, userID).Update("name", name))
	if err != nil {
		return model.Passkey{}, fmt.Errorf("rename passkey: %w", err)
	}
	return passkey, nil
}

// RecordPasskeyUse stores the credential as it is after a sign-in, with its
// new sign count and flags, and sets the time it was last used.
func (r *Repo) RecordPasskeyUse(ctx context.Context, id uint, data []byte) error {
	err := affected(r.db.WithContext(ctx).Model(&model.Passkey{}).Where("id = ?", id).
		Updates(map[string]any{"data": data, "last_used_at": now()}))
	if err != nil {
		return fmt.Errorf("record passkey use: %w", err)
	}
	return nil
}

// DeletePasskey removes a passkey, or returns ErrLastLogin.
func (r *Repo) DeletePasskey(ctx context.Context, userID, id uint) error {
	if err := r.deleteLogin(ctx, userID, id, &model.Passkey{}); err != nil {
		return fmt.Errorf("delete passkey: %w", err)
	}
	return nil
}

// RemovePassword removes a user's password, or returns ErrLastLogin. It does
// nothing if there is no password.
func (r *Repo) RemovePassword(ctx context.Context, userID uint) error {
	err := r.transaction(ctx, func(tx *gorm.DB) error {
		user, err := userByID(tx, userID)
		if err != nil || user.PasswordHash == nil {
			return err
		}
		if err := requireAnotherLogin(tx, userID); err != nil {
			return err
		}
		return tx.Model(&user).Update("password_hash", nil).Error
	})
	if err != nil {
		return fmt.Errorf("remove password: %w", err)
	}
	return nil
}

// deleteLogins removes every way into an account but its password.
func deleteLogins(tx *gorm.DB, userID uint) error {
	for _, row := range []any{
		&model.Passkey{}, &model.Identity{}, &model.Session{}, &model.EmailToken{}, &model.Ceremony{},
	} {
		if err := tx.Where("user_id = ?", userID).Delete(row).Error; err != nil {
			return err
		}
	}
	return nil
}

func linkIdentity(db *gorm.DB, userID uint, identity *model.Identity) error {
	identity.UserID = userID
	identity.Email = NormalizeEmail(identity.Email)
	return create(db, identity)
}

// deleteLogin deletes one passkey or identity; row is a pointer to an empty one.
func (r *Repo) deleteLogin(ctx context.Context, userID, id uint, row any) error {
	return r.transaction(ctx, func(tx *gorm.DB) error {
		if err := tx.Where("id = ? AND user_id = ?", id, userID).First(row).Error; err != nil {
			return mapError(err)
		}
		if err := requireAnotherLogin(tx, userID); err != nil {
			return err
		}
		return tx.Delete(row).Error
	})
}

func requireAnotherLogin(tx *gorm.DB, userID uint) error {
	var logins int
	err := tx.Raw(`SELECT (password_hash IS NOT NULL)
		+ (SELECT count(*) FROM passkeys WHERE user_id = users.id)
		+ (SELECT count(*) FROM identities WHERE user_id = users.id)
		FROM users WHERE id = ?`, userID).Scan(&logins).Error
	if err != nil {
		return err
	}
	if logins < 2 {
		return ErrLastLogin
	}
	return nil
}
