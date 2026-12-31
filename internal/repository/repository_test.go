package repository

import (
	"errors"
	"path/filepath"
	"slices"
	"testing"
	"time"

	"github.com/jwhumphries/lilt/internal/model"
)

func testRepo(t *testing.T) *Repo {
	t.Helper()
	return openRepo(t, ":memory:")
}

func openRepo(t *testing.T, path string) *Repo {
	t.Helper()
	repo, err := Open(path)
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	t.Cleanup(func() {
		if err := repo.Close(); err != nil {
			t.Errorf("Close: %v", err)
		}
	})
	return repo
}

func wantErr(t *testing.T, what string, got, want error) {
	t.Helper()
	if !errors.Is(got, want) {
		t.Errorf("%s = %v, want %v", what, got, want)
	}
}

func noErr(t *testing.T, what string, err error) {
	t.Helper()
	if err != nil {
		t.Fatalf("%s: %v", what, err)
	}
}

func seedUser(t *testing.T, repo *Repo, email string) model.User {
	t.Helper()
	user, err := repo.CreateUser(t.Context(), email, "Test", "hash")
	noErr(t, "CreateUser", err)
	return user
}

func seedIdentity(t *testing.T, repo *Repo, userID uint, subject string) model.Identity {
	t.Helper()
	identity, err := repo.LinkIdentity(t.Context(), userID, model.Identity{Provider: "github", Subject: subject, Email: "id@example.com"})
	noErr(t, "LinkIdentity", err)
	return identity
}

func seedPasskey(t *testing.T, repo *Repo, userID uint, credentialID string) model.Passkey {
	t.Helper()
	passkey, err := repo.AddPasskey(t.Context(), model.Passkey{
		UserID: userID, CredentialID: []byte(credentialID), Name: "Laptop", Data: []byte("{}"),
	})
	noErr(t, "AddPasskey", err)
	return passkey
}

func seedSession(t *testing.T, repo *Repo, userID uint, hash string, ttl time.Duration) model.Session {
	t.Helper()
	session, err := repo.CreateSession(t.Context(), model.Session{UserID: userID, TokenHash: hash, ExpiresAt: time.Now().Add(ttl)})
	noErr(t, "CreateSession", err)
	return session
}

func seedToken(t *testing.T, repo *Repo, user model.User, purpose model.EmailPurpose, hash string, ttl time.Duration) model.EmailToken {
	t.Helper()
	token, err := repo.CreateEmailToken(t.Context(), model.EmailToken{
		UserID: user.ID, TokenHash: hash, Purpose: purpose, Email: user.Email, ExpiresAt: time.Now().Add(ttl),
	})
	noErr(t, "CreateEmailToken", err)
	return token
}

func seedCeremony(t *testing.T, repo *Repo, userID *uint, hash string, ttl time.Duration) model.Ceremony {
	t.Helper()
	ceremony, err := repo.CreateCeremony(t.Context(), model.Ceremony{
		UserID: userID, TokenHash: hash, Data: []byte("challenge"), ExpiresAt: time.Now().Add(ttl),
	})
	noErr(t, "CreateCeremony", err)
	return ceremony
}

func seedDocument(t *testing.T, repo *Repo, userID uint, title string) model.Document {
	t.Helper()
	doc, _, err := repo.CreateDocument(t.Context(), userID, NewDocument{Title: title, Content: "[Verse]\nHold the light"})
	noErr(t, "CreateDocument", err)
	return doc
}

func seedTag(t *testing.T, repo *Repo, userID uint, name string) model.Tag {
	t.Helper()
	tag, err := repo.CreateTag(t.Context(), userID, name, nil)
	noErr(t, "CreateTag", err)
	return tag
}

var tables = []string{
	"users", "identities", "passkeys", "sessions", "email_tokens", "ceremonies", "documents", "tags", "document_tags",
}

func countRows(t *testing.T, repo *Repo, table string) int {
	t.Helper()
	var n int64
	noErr(t, "count "+table, repo.db.Table(table).Count(&n).Error)
	return int(n)
}

// seedEverything puts at least one row for the user in every table.
func seedEverything(t *testing.T, repo *Repo, email string) model.User {
	t.Helper()
	user := seedUser(t, repo, email)
	seedIdentity(t, repo, user.ID, email)
	seedPasskey(t, repo, user.ID, email)
	seedSession(t, repo, user.ID, "session "+email, time.Hour)
	seedToken(t, repo, user, model.PurposeVerify, "token "+email, time.Hour)
	seedCeremony(t, repo, &user.ID, "ceremony "+email, time.Hour)
	doc := seedDocument(t, repo, user.ID, "Song")
	tag := seedTag(t, repo, user.ID, "Folk")
	_, err := repo.PatchDocument(t.Context(), user.ID, doc.ID, DocumentPatch{TagIDs: &[]uint{tag.ID}})
	noErr(t, "PatchDocument", err)
	return user
}

type schemaObject struct {
	Name     string
	SQL      string
	Rootpage int
}

func readSchema(t *testing.T, repo *Repo) []schemaObject {
	t.Helper()
	var objects []schemaObject
	noErr(t, "read schema", repo.db.Raw("SELECT name, sql, rootpage FROM sqlite_master ORDER BY name").Scan(&objects).Error)
	return objects
}

func TestOpenAppliesPragmas(t *testing.T) {
	repo := openRepo(t, filepath.Join(t.TempDir(), "sub", "test.db"))

	var mode string
	if err := repo.db.Raw("PRAGMA journal_mode").Scan(&mode).Error; err != nil || mode != "wal" {
		t.Errorf("journal_mode = %q (err %v), want wal", mode, err)
	}
	var fk int
	if err := repo.db.Raw("PRAGMA foreign_keys").Scan(&fk).Error; err != nil || fk != 1 {
		t.Errorf("foreign_keys = %d (err %v), want 1", fk, err)
	}
}

func TestMigrateTwiceChangesNothing(t *testing.T) {
	path := filepath.Join(t.TempDir(), "test.db")
	first, err := Open(path)
	noErr(t, "Open", err)
	user := seedEverything(t, first, "a@example.com")
	before := readSchema(t, first)
	noErr(t, "Close", first.Close())

	repo := openRepo(t, path)
	noErr(t, "migrate again", migrate(repo.db))
	if after := readSchema(t, repo); !slices.Equal(before, after) {
		t.Errorf("schema changed:\nbefore %+v\nafter  %+v", before, after)
	}
	for _, name := range []string{"idx_documents_user_updated", "idx_documents_user_client_key", "idx_tags_user_name"} {
		if !slices.ContainsFunc(before, func(o schemaObject) bool { return o.Name == name }) {
			t.Errorf("index %s is missing", name)
		}
	}
	for _, table := range tables {
		if n := countRows(t, repo, table); n != 1 {
			t.Errorf("%s has %d rows, want 1", table, n)
		}
	}
	_, err = repo.CreateTag(t.Context(), user.ID, "FOLK", nil)
	wantErr(t, "CreateTag after a second migration", err, ErrConflict)
}

func TestMigrateKeepsChildRowsWhenATableIsRebuilt(t *testing.T) {
	repo := testRepo(t)
	seedEverything(t, repo, "a@example.com")
	want := readSchema(t, repo)
	noErr(t, "foreign keys off", repo.db.Exec("PRAGMA foreign_keys = OFF").Error)
	noErr(t, "age the schema", repo.db.Migrator().DropConstraint(&model.Document{}, "fk_documents_user"))
	noErr(t, "foreign keys on", repo.db.Exec("PRAGMA foreign_keys = ON").Error)

	noErr(t, "migrate", migrate(repo.db))

	got := readSchema(t, repo)
	sameName := func(a, b schemaObject) bool { return a.Name == b.Name }
	if !slices.EqualFunc(want, got, sameName) {
		t.Errorf("schema = %+v, want every table and index in %+v", got, want)
	}
	for _, table := range tables {
		if n := countRows(t, repo, table); n != 1 {
			t.Errorf("%s has %d rows, want 1", table, n)
		}
	}
	noErr(t, "DeleteUser", repo.DeleteUser(t.Context(), 1))
	if n := countRows(t, repo, "documents"); n != 0 {
		t.Errorf("%d documents after deleting their user, want foreign keys back on", n)
	}
}

func TestTimesCompareAsText(t *testing.T) {
	repo := testRepo(t)
	user := seedUser(t, repo, "a@example.com")
	east := time.FixedZone("east", 5*60*60)
	at := time.Date(2030, 1, 2, 3, 4, 5, 0, east)

	_, err := repo.CreateSession(t.Context(), model.Session{UserID: user.ID, TokenHash: "h", ExpiresAt: at})
	noErr(t, "CreateSession", err)

	var stored string
	noErr(t, "read expiry", repo.db.Raw("SELECT CAST(expires_at AS TEXT) || '' FROM sessions").Scan(&stored).Error)
	if want := "2030-01-01T22:04:05.000000000Z"; stored != want {
		t.Errorf("stored expiry = %q, want %q", stored, want)
	}
	session, err := repo.SessionByTokenHash(t.Context(), "h")
	noErr(t, "SessionByTokenHash", err)
	if !session.ExpiresAt.Equal(at) || session.ExpiresAt.Location() != time.UTC {
		t.Errorf("ExpiresAt = %v, want %v in UTC", session.ExpiresAt, at.UTC())
	}
}
