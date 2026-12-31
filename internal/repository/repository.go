// Package repository is the persistence layer over SQLite and GORM. It is the
// only package that imports gorm.
package repository

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/ncruces/go-sqlite3/gormlite"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
	"gorm.io/gorm/logger"

	"github.com/jwhumphries/lilt/internal/model"
)

var (
	// ErrNotFound is returned when a requested row does not exist or belongs
	// to another user.
	ErrNotFound = errors.New("not found")
	// ErrConflict is returned when a unique value is taken or a revision is
	// stale.
	ErrConflict = errors.New("conflict")
	// ErrLastLogin is returned when removing a user's only way to sign in.
	ErrLastLogin = errors.New("last way to sign in")
	// ErrPasskeyLimit is returned when a user already has MaxPasskeys.
	ErrPasskeyLimit = errors.New("too many passkeys")
)

// dsnOptions fixes the width of stored times so that comparing them as text
// orders them, which RFC 3339 with trimmed fractions does not. Immediate
// transactions take the write lock before reading, so checks inside them hold.
const dsnOptions = "?_txlock=immediate" +
	"&_timefmt=2006-01-02T15:04:05.000000000Z07:00" +
	"&_pragma=busy_timeout(5000)&_pragma=journal_mode(WAL)&_pragma=foreign_keys(1)"

// Repo provides all database operations.
type Repo struct {
	db *gorm.DB
	// Limits may be changed before the first use.
	Limits Limits
}

// Open opens the SQLite database at path, creating it if needed, and migrates
// the schema. Use ":memory:" for tests.
func Open(path string) (*Repo, error) {
	if path != ":memory:" {
		if err := os.MkdirAll(filepath.Dir(path), 0o750); err != nil { //nolint:forbidigo // SQLite opens path on the real disk, so its directory must exist there
			return nil, fmt.Errorf("create database directory: %w", err)
		}
	}
	db, err := gorm.Open(gormlite.Open("file:"+path+dsnOptions), &gorm.Config{
		Logger:         logger.Default.LogMode(logger.Silent),
		NowFunc:        now,
		TranslateError: true,
	})
	if err != nil {
		return nil, fmt.Errorf("open database: %w", err)
	}
	sqlDB, err := db.DB()
	if err != nil {
		return nil, fmt.Errorf("access connection pool: %w", err)
	}
	if path == ":memory:" {
		// A second connection would see a separate, empty database.
		sqlDB.SetMaxOpenConns(1)
	}
	if err := migrate(db); err != nil {
		_ = sqlDB.Close()
		return nil, fmt.Errorf("migrate database: %w", err)
	}
	return &Repo{db: db, Limits: DefaultLimits()}, nil
}

// Close releases the database connections.
func (r *Repo) Close() error {
	sqlDB, err := r.db.DB()
	if err != nil {
		return err
	}
	return sqlDB.Close()
}

// migrate is safe to run on every start. GORM changes a column by rebuilding
// its table, and dropping the old one would cascade to its children, so
// foreign keys are off on the one connection it uses.
func migrate(db *gorm.DB) error {
	return db.Connection(func(tx *gorm.DB) (err error) {
		if err := tx.Exec("PRAGMA foreign_keys = OFF").Error; err != nil {
			return err
		}
		defer func() {
			err = errors.Join(err, tx.Exec("PRAGMA foreign_keys = ON").Error)
		}()
		if err := tx.AutoMigrate(
			&model.User{},
			&model.Identity{},
			&model.Passkey{},
			&model.Session{},
			&model.EmailToken{},
			&model.Ceremony{},
			&model.Document{},
			&model.Tag{},
			&model.DocumentTag{},
			&model.SiteDay{},
			&model.UserDay{},
			&model.Setting{},
		); err != nil {
			return err
		}
		for _, index := range []string{
			"CREATE INDEX IF NOT EXISTS idx_documents_user_updated ON documents (user_id, updated_at DESC)",
			"CREATE UNIQUE INDEX IF NOT EXISTS idx_documents_user_client_key ON documents (user_id, client_key) WHERE client_key IS NOT NULL",
			"CREATE UNIQUE INDEX IF NOT EXISTS idx_tags_user_name ON tags (user_id, lower(name))",
			"CREATE INDEX IF NOT EXISTS idx_documents_user_size ON documents (user_id, size)",
		} {
			if err := tx.Exec(index).Error; err != nil {
				return err
			}
		}
		return countOldSizes(tx)
	})
}

// countOldSizes gives documents from before there was a size their own. It
// reads them all, so it does that only once.
func countOldSizes(db *gorm.DB) error {
	const name = "sizes_counted"
	var done int64
	if err := db.Model(&model.Setting{}).Where("name = ?", name).Count(&done).Error; err != nil || done > 0 {
		return err
	}
	return db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Exec(`UPDATE documents SET size =
			octet_length(title) + octet_length(content) + octet_length(scratchpad) + octet_length(description)`).Error; err != nil {
			return err
		}
		return create(tx, &model.Setting{Name: name, Value: "true"})
	})
}

func (r *Repo) transaction(ctx context.Context, fn func(tx *gorm.DB) error) error {
	return r.db.WithContext(ctx).Transaction(fn)
}

func now() time.Time {
	return time.Now().UTC()
}

// NormalizeEmail is how emails are stored and compared.
func NormalizeEmail(email string) string {
	return strings.ToLower(strings.TrimSpace(email))
}

// mapError turns gorm's errors into this package's. A broken foreign key
// means the parent row is gone.
func mapError(err error) error {
	switch {
	case errors.Is(err, gorm.ErrRecordNotFound), errors.Is(err, gorm.ErrForeignKeyViolated):
		return ErrNotFound
	case errors.Is(err, gorm.ErrDuplicatedKey):
		return ErrConflict
	}
	return err
}

func create(db *gorm.DB, row any) error {
	return mapError(db.Omit(clause.Associations).Create(row).Error)
}

// affected returns ErrNotFound when a write matched no row.
func affected(res *gorm.DB) error {
	if res.Error != nil {
		return mapError(res.Error)
	}
	if res.RowsAffected == 0 {
		return ErrNotFound
	}
	return nil
}
