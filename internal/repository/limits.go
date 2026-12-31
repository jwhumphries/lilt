package repository

import (
	"context"
	"errors"
	"fmt"
	"strconv"
	"time"

	"gorm.io/gorm"

	"github.com/jwhumphries/lilt/internal/model"
)

// ErrSignupsClosed is returned when no account can be made now.
var ErrSignupsClosed = errors.New("sign-ups are closed")

// AccountLimits is the room one account has.
type AccountLimits struct {
	Documents   int64
	StoredBytes int64
	// DayBytes limits what is written in a UTC day. The backup keeps every
	// change for a week, so writing costs more than storing.
	DayBytes int64
}

// Limits keeps bots from filling the disk or running up the backup bill.
type Limits struct {
	Confirmed, Unconfirmed AccountLimits
	Tags                   int64
	// These are for the whole site.
	DaySignups    int64
	DatabaseBytes int64
	DayBytes      int64
	// MinWrite is the least a change counts as: the smallest one still copies
	// whole database pages to the backup.
	MinWrite int64
}

// DefaultLimits returns limits far from what someone writing songs needs.
func DefaultLimits() Limits {
	return Limits{
		Confirmed:     AccountLimits{Documents: 1000, StoredBytes: 10_000_000, DayBytes: 300_000_000},
		Unconfirmed:   AccountLimits{Documents: 20, StoredBytes: 1_000_000, DayBytes: 30_000_000},
		Tags:          200,
		DaySignups:    100,
		DatabaseBytes: 700_000_000,
		DayBytes:      5_000_000_000,
		MinWrite:      8000,
	}
}

// LimitReason says which limit was reached.
type LimitReason string

// Every limit on writing.
const (
	LimitDocuments LimitReason = "documents"
	LimitStored    LimitReason = "stored text"
	LimitTags      LimitReason = "tags"
	LimitDay       LimitReason = "written today"
	LimitSiteDay   LimitReason = "written today by everyone"
	LimitSiteFull  LimitReason = "database size"
)

// LimitError is returned when a change would pass a limit. Nothing is changed.
type LimitError struct {
	Reason LimitReason
	Max    int64
	// Unconfirmed is true when confirming the email would give more room.
	Unconfirmed bool
}

func (e *LimitError) Error() string {
	return fmt.Sprintf("limit reached: %s, %d", e.Reason, e.Max)
}

// change is a write to a user's documents or tags.
type change struct {
	newDocument, newTag bool
	// grows is true when it adds text.
	grows bool
	// size is that of the whole document afterwards.
	size int64
}

// spend counts a change that tx has just made, or returns a LimitError, which
// must undo it.
func (r *Repo) spend(tx *gorm.DB, userID uint, c change) error {
	day := today()
	var used struct {
		Confirmed                             bool
		Documents, Stored, Tags, Day, SiteDay int64
	}
	err := tx.Raw(`SELECT email_verified_at IS NOT NULL AS confirmed,
		(SELECT COUNT(*) FROM documents WHERE user_id = users.id) AS documents,
		(SELECT COALESCE(SUM(size), 0) FROM documents WHERE user_id = users.id) AS stored,
		(SELECT COUNT(*) FROM tags WHERE user_id = users.id) AS tags,
		COALESCE((SELECT bytes FROM user_days WHERE user_id = users.id AND day = ?), 0) AS day,
		COALESCE((SELECT bytes FROM site_days WHERE day = ?), 0) AS site_day
		FROM users WHERE id = ?`, day, day, userID).Scan(&used).Error
	if err != nil {
		return err
	}
	limits := r.Limits.Confirmed
	if !used.Confirmed {
		limits = r.Limits.Unconfirmed
	}
	reached := func(reason LimitReason, limit, confirmed int64) error {
		return &LimitError{Reason: reason, Max: limit, Unconfirmed: limit < confirmed}
	}
	written := max(c.size, r.Limits.MinWrite)
	switch {
	case c.newDocument && used.Documents > limits.Documents:
		return reached(LimitDocuments, limits.Documents, r.Limits.Confirmed.Documents)
	case c.grows && used.Stored > limits.StoredBytes:
		return reached(LimitStored, limits.StoredBytes, r.Limits.Confirmed.StoredBytes)
	case c.newTag && used.Tags > r.Limits.Tags:
		return &LimitError{Reason: LimitTags, Max: r.Limits.Tags}
	case used.Day+written > limits.DayBytes:
		return reached(LimitDay, limits.DayBytes, r.Limits.Confirmed.DayBytes)
	case used.SiteDay+written > r.Limits.DayBytes:
		return &LimitError{Reason: LimitSiteDay, Max: r.Limits.DayBytes}
	}
	if c.newDocument || c.newTag || c.grows {
		size, err := databaseBytes(tx)
		if err != nil {
			return err
		}
		if size > r.Limits.DatabaseBytes {
			return &LimitError{Reason: LimitSiteFull, Max: r.Limits.DatabaseBytes}
		}
	}
	err = tx.Exec(`INSERT INTO user_days (created_at, user_id, day, saves, bytes) VALUES (?, ?, ?, 1, ?)
		ON CONFLICT (user_id, day) DO UPDATE SET saves = saves + 1, bytes = bytes + excluded.bytes`,
		now(), userID, day, written).Error
	if err != nil {
		return mapError(err)
	}
	return addToSiteDay(tx, model.SiteDay{Day: day, Bytes: written})
}

// addToSiteDay adds the numbers of add to those of its day.
func addToSiteDay(tx *gorm.DB, add model.SiteDay) error {
	return tx.Exec(`INSERT INTO site_days (created_at, day, visits, visitors, signups, bytes) VALUES (?, ?, ?, ?, ?, ?)
		ON CONFLICT (day) DO UPDATE SET visits = visits + excluded.visits, visitors = visitors + excluded.visitors,
		signups = signups + excluded.signups, bytes = bytes + excluded.bytes`,
		now(), add.Day, add.Visits, add.Visitors, add.Signups, add.Bytes).Error
}

// databaseBytes leaves out pages that deleting has freed.
func databaseBytes(db *gorm.DB) (int64, error) {
	var bytes int64
	err := db.Raw("SELECT (page_count - freelist_count) * page_size FROM pragma_page_count, pragma_freelist_count, pragma_page_size").
		Scan(&bytes).Error
	return bytes, err
}

const (
	signupsSetting = "signups_open"
	dayFormat      = "2006-01-02"
)

func today() string {
	return now().Format(dayFormat)
}

func daysAgo(days int) string {
	return now().Add(-time.Duration(days) * 24 * time.Hour).Format(dayFormat)
}

// SignupsOpen reports the admin's switch, which starts as on.
func (r *Repo) SignupsOpen(ctx context.Context) (bool, error) {
	open, err := signupsOpen(r.db.WithContext(ctx))
	if err != nil {
		return false, fmt.Errorf("read sign-up switch: %w", err)
	}
	return open, nil
}

// SetSignupsOpen turns the switch.
func (r *Repo) SetSignupsOpen(ctx context.Context, open bool) error {
	err := r.db.WithContext(ctx).Exec(`INSERT INTO settings (created_at, name, value) VALUES (?, ?, ?)
		ON CONFLICT (name) DO UPDATE SET value = excluded.value`, now(), signupsSetting, strconv.FormatBool(open)).Error
	if err != nil {
		return fmt.Errorf("set sign-up switch: %w", err)
	}
	return nil
}

// SignupsAllowed reports whether an account can be made now: the switch is on
// and neither the day's number nor the database is full.
func (r *Repo) SignupsAllowed(ctx context.Context) (bool, error) {
	allowed, err := r.signupsAllowed(r.db.WithContext(ctx))
	if err != nil {
		return false, fmt.Errorf("check sign-ups: %w", err)
	}
	return allowed, nil
}

func (r *Repo) signupsAllowed(db *gorm.DB) (bool, error) {
	open, err := signupsOpen(db)
	if err != nil || !open {
		return false, err
	}
	var signups int64
	if err := db.Raw("SELECT COALESCE(SUM(signups), 0) FROM site_days WHERE day = ?", today()).Scan(&signups).Error; err != nil {
		return false, err
	}
	size, err := databaseBytes(db)
	return signups < r.Limits.DaySignups && size < r.Limits.DatabaseBytes, err
}

func signupsOpen(db *gorm.DB) (bool, error) {
	var closed int64
	err := db.Model(&model.Setting{}).Where("name = ? AND value = ?", signupsSetting, "false").Count(&closed).Error
	return closed == 0, err
}

// signUp stores a new user, or returns ErrSignupsClosed.
func (r *Repo) signUp(tx *gorm.DB, user *model.User) error {
	allowed, err := r.signupsAllowed(tx)
	if err != nil {
		return err
	}
	if !allowed {
		return ErrSignupsClosed
	}
	if err := create(tx, user); err != nil {
		return err
	}
	return addToSiteDay(tx, model.SiteDay{Day: today(), Signups: 1})
}
