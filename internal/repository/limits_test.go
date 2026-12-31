package repository

import (
	"errors"
	"fmt"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/jwhumphries/lilt/internal/model"
)

// limitedRepo has room for a few small documents.
func limitedRepo(t *testing.T) *Repo {
	t.Helper()
	repo := testRepo(t)
	repo.Limits = Limits{
		Confirmed:   AccountLimits{Documents: 3, StoredBytes: 100, DayBytes: 1000},
		Unconfirmed: AccountLimits{Documents: 3, StoredBytes: 100, DayBytes: 1000},
		Tags:        2, DaySignups: 100, DatabaseBytes: 1e9, DayBytes: 1e9, MinWrite: 10,
	}
	return repo
}

func wantLimit(t *testing.T, what string, err error, reason LimitReason, limit int64) {
	t.Helper()
	var got *LimitError
	if !errors.As(err, &got) || got.Reason != reason || got.Max != limit {
		t.Errorf("%s = %v, want limit %v of %d", what, err, reason, limit)
	}
}

func addText(t *testing.T, repo *Repo, userID uint, bytes int) model.Document {
	t.Helper()
	doc, _, err := repo.CreateDocument(t.Context(), userID, NewDocument{Content: strings.Repeat("a", bytes)})
	noErr(t, "CreateDocument", err)
	return doc
}

func save(t *testing.T, repo *Repo, doc model.Document, bytes int) (model.Document, error) {
	t.Helper()
	return repo.SaveDocument(t.Context(), doc.UserID, doc.ID, DocumentText{Content: strings.Repeat("b", bytes), Revision: doc.Revision})
}

// moveDays makes everything counted so far happen days earlier.
func moveDays(t *testing.T, repo *Repo, days int) {
	t.Helper()
	for _, table := range []string{"user_days", "site_days"} {
		noErr(t, "move "+table, repo.db.Exec(fmt.Sprintf("UPDATE %s SET day = date(day, '-%d days')", table, days)).Error)
	}
}

func TestDocumentCountLimit(t *testing.T) {
	repo := limitedRepo(t)
	ctx := t.Context()
	user, other := seedUser(t, repo, "a@example.com"), seedUser(t, repo, "b@example.com")
	first, _, err := repo.CreateDocument(ctx, user.ID, NewDocument{ClientKey: "k"})
	noErr(t, "CreateDocument", err)
	addText(t, repo, user.ID, 0)
	addText(t, repo, user.ID, 0)

	_, _, err = repo.CreateDocument(ctx, user.ID, NewDocument{})
	wantLimit(t, "a fourth document", err, LimitDocuments, 3)
	_, err = repo.DuplicateDocument(ctx, user.ID, first.ID)
	wantLimit(t, "a duplicate", err, LimitDocuments, 3)
	again, created, err := repo.CreateDocument(ctx, user.ID, NewDocument{ClientKey: "k"})
	if err != nil || created || again.ID != first.ID {
		t.Errorf("repeated client key = %+v, %v, %v; want the first document", again, created, err)
	}
	addText(t, repo, other.ID, 0)

	noErr(t, "DeleteDocument", repo.DeleteDocument(ctx, user.ID, first.ID))
	addText(t, repo, user.ID, 0)
}

func TestStoredTextLimit(t *testing.T) {
	repo := limitedRepo(t)
	ctx := t.Context()
	user := seedUser(t, repo, "a@example.com")
	doc := addText(t, repo, user.ID, 60)
	full := addText(t, repo, user.ID, 40)

	_, _, err := repo.CreateDocument(ctx, user.ID, NewDocument{Title: "é"})
	wantLimit(t, "a create past it", err, LimitStored, 100)
	_, err = repo.DuplicateDocument(ctx, user.ID, full.ID)
	wantLimit(t, "a duplicate past it", err, LimitStored, 100)
	_, err = save(t, repo, doc, 61)
	wantLimit(t, "a longer save", err, LimitStored, 100)
	longer := "x"
	_, err = repo.PatchDocument(ctx, user.ID, doc.ID, DocumentPatch{Description: &longer})
	wantLimit(t, "a description", err, LimitStored, 100)
	if got, _ := repo.GetDocument(ctx, user.ID, doc.ID); got.Revision != 1 || got.Description != "" {
		t.Errorf("document = %+v, want the refused changes undone", got)
	}

	stale := doc
	stale.Revision = 9
	_, err = save(t, repo, stale, 90)
	wantErr(t, "a stale save past it", err, ErrConflict)

	doc, err = save(t, repo, doc, 60)
	noErr(t, "a save of the same length", err)
	repo.Limits.Confirmed.StoredBytes, repo.Limits.Unconfirmed.StoredBytes = 50, 50
	doc, err = save(t, repo, doc, 59)
	noErr(t, "a shorter save while over it", err)
	noErr(t, "DeleteDocument", repo.DeleteDocument(ctx, user.ID, full.ID))
	doc, err = save(t, repo, doc, 20)
	noErr(t, "a much shorter save", err)
	_, err = repo.PatchDocument(ctx, user.ID, doc.ID, DocumentPatch{Description: &longer})
	noErr(t, "a description with room", err)
	if _, err = save(t, repo, doc, 49); err != nil {
		t.Errorf("a save up to the limit = %v, want it to count the description once", err)
	}
	doc.Revision++
	_, err = save(t, repo, doc, 50)
	wantLimit(t, "a save past it with a description", err, LimitStored, 50)
}

func TestDayLimit(t *testing.T) {
	repo := limitedRepo(t)
	repo.Limits.Unconfirmed.DayBytes = 100
	ctx := t.Context()
	user, other := seedUser(t, repo, "a@example.com"), seedUser(t, repo, "b@example.com")
	doc := addText(t, repo, user.ID, 50)
	doc, err := save(t, repo, doc, 40)
	noErr(t, "SaveDocument", err)
	_, err = repo.CreateTag(ctx, user.ID, "Folk", nil) // counts as the least, 10
	noErr(t, "CreateTag", err)

	_, err = save(t, repo, doc, 1)
	wantLimit(t, "a shorter save", err, LimitDay, 100)
	_, err = repo.CreateTag(ctx, user.ID, "Blues", nil)
	wantLimit(t, "a tag", err, LimitDay, 100)
	_, err = repo.PatchDocument(ctx, user.ID, doc.ID, DocumentPatch{TagIDs: &[]uint{}})
	wantLimit(t, "a patch", err, LimitDay, 100)
	addText(t, repo, other.ID, 50)
	noErr(t, "DeleteDocument", repo.DeleteDocument(ctx, user.ID, doc.ID))

	moveDays(t, repo, 1)
	addText(t, repo, user.ID, 50)
}

func TestSiteLimits(t *testing.T) {
	repo := limitedRepo(t)
	repo.Limits.DayBytes = 100
	ctx := t.Context()
	user, other := seedUser(t, repo, "a@example.com"), seedUser(t, repo, "b@example.com")
	addText(t, repo, user.ID, 60)
	noErr(t, "DeleteUser", repo.DeleteUser(ctx, user.ID))
	_, _, err := repo.CreateDocument(ctx, other.ID, NewDocument{Content: strings.Repeat("a", 41)})
	wantLimit(t, "a create past the site's day", err, LimitSiteDay, 100)
	doc := addText(t, repo, other.ID, 40)

	moveDays(t, repo, 1)
	repo.Limits.DatabaseBytes = 1
	_, _, err = repo.CreateDocument(ctx, other.ID, NewDocument{})
	wantLimit(t, "a create at a full site", err, LimitSiteFull, 1)
	_, err = save(t, repo, doc, 41)
	wantLimit(t, "a longer save at a full site", err, LimitSiteFull, 1)
	_, err = repo.CreateTag(ctx, other.ID, "Folk", nil)
	wantLimit(t, "a tag at a full site", err, LimitSiteFull, 1)
	_, err = save(t, repo, doc, 39)
	noErr(t, "a shorter save at a full site", err)
	_, err = repo.CreateUser(ctx, "c@example.com", "Test", "hash")
	wantErr(t, "a sign-up at a full site", err, ErrSignupsClosed)
}

func TestConfirmedAccountsHaveMoreRoom(t *testing.T) {
	repo := limitedRepo(t)
	repo.Limits.Unconfirmed.Documents = 1
	user := seedUser(t, repo, "a@example.com")
	addText(t, repo, user.ID, 0)
	_, _, err := repo.CreateDocument(t.Context(), user.ID, NewDocument{})
	wantLimit(t, "a second document", err, LimitDocuments, 1)
	var limit *LimitError
	if !errors.As(err, &limit) || !limit.Unconfirmed {
		t.Errorf("limit = %+v, want it to say that confirming helps", limit)
	}

	noErr(t, "verify", setVerifiedEmail(repo.db, user.ID, user.Email))
	addText(t, repo, user.ID, 0)
	addText(t, repo, user.ID, 0)
	_, _, err = repo.CreateDocument(t.Context(), user.ID, NewDocument{})
	wantLimit(t, "a fourth document", err, LimitDocuments, 3)
	if !errors.As(err, &limit) || limit.Unconfirmed {
		t.Errorf("limit = %+v, want nothing about confirming", limit)
	}
}

func TestTagLimit(t *testing.T) {
	repo := limitedRepo(t)
	user := seedUser(t, repo, "a@example.com")
	for _, name := range []string{"Folk", "Blues"} {
		_, err := repo.CreateTag(t.Context(), user.ID, name, nil)
		noErr(t, "CreateTag", err)
	}
	_, err := repo.CreateTag(t.Context(), user.ID, "Jazz", nil)
	wantLimit(t, "a third tag", err, LimitTags, 2)
}

func TestLimitHoldsForParallelCreates(t *testing.T) {
	repo := openRepo(t, filepath.Join(t.TempDir(), "lilt.db"))
	repo.Limits.Unconfirmed.Documents = 5
	user := seedUser(t, repo, "a@example.com")
	var wg sync.WaitGroup
	for range 20 {
		wg.Go(func() { _, _, _ = repo.CreateDocument(t.Context(), user.ID, NewDocument{Title: "x"}) })
	}
	wg.Wait()
	docs, err := repo.ListDocuments(t.Context(), user.ID)
	if err != nil || len(docs) != 5 {
		t.Errorf("documents = %d, %v; want 5", len(docs), err)
	}
}

func TestDaySignups(t *testing.T) {
	repo := limitedRepo(t)
	repo.Limits.DaySignups = 2
	ctx := t.Context()
	gone := seedUser(t, repo, "a@example.com")
	_, err := repo.CreateUser(ctx, "a@example.com", "Test", "hash")
	wantErr(t, "a taken email", err, ErrConflict)
	_, err = repo.CreateUserWithIdentity(ctx, "Test", model.Identity{Provider: "github", Subject: "1", Email: "b@example.com"})
	noErr(t, "CreateUserWithIdentity", err)
	noErr(t, "DeleteUser", repo.DeleteUser(ctx, gone.ID))

	_, err = repo.CreateUser(ctx, "c@example.com", "Test", "hash")
	wantErr(t, "a third sign-up", err, ErrSignupsClosed)
	_, err = repo.CreateUserWithIdentity(ctx, "Test", model.Identity{Provider: "github", Subject: "2", Email: "c@example.com"})
	wantErr(t, "a third sign-up by provider", err, ErrSignupsClosed)
	if allowed, err := repo.SignupsAllowed(ctx); err != nil || allowed {
		t.Errorf("SignupsAllowed = %v, %v; want false", allowed, err)
	}

	moveDays(t, repo, 1)
	seedUser(t, repo, "c@example.com")
}

func TestSignupSwitch(t *testing.T) {
	path := filepath.Join(t.TempDir(), "lilt.db")
	repo := openRepo(t, path)
	ctx := t.Context()
	want := func(repo *Repo, open bool) {
		t.Helper()
		got, err := repo.SignupsOpen(ctx)
		allowed, allowedErr := repo.SignupsAllowed(ctx)
		if err != nil || allowedErr != nil || got != open || allowed != open {
			t.Errorf("open = %v, %v, allowed = %v, %v; want %v", got, err, allowed, allowedErr, open)
		}
	}
	want(repo, true)
	noErr(t, "SetSignupsOpen", repo.SetSignupsOpen(ctx, false))
	want(repo, false)
	_, err := repo.CreateUser(ctx, "a@example.com", "Test", "hash")
	wantErr(t, "a sign-up while closed", err, ErrSignupsClosed)
	again := openRepo(t, path)
	want(again, false)
	noErr(t, "SetSignupsOpen", again.SetSignupsOpen(ctx, true))
	want(repo, true)
}

func TestOldDocumentsGetASize(t *testing.T) {
	path := filepath.Join(t.TempDir(), "lilt.db")
	repo := openRepo(t, path)
	user := seedUser(t, repo, "a@example.com")
	_, _, err := repo.CreateDocument(t.Context(), user.ID, NewDocument{Title: "é", Content: "abc", Scratchpad: "de"})
	noErr(t, "CreateDocument", err)
	noErr(t, "drop index", repo.db.Exec("DROP INDEX idx_documents_user_size").Error)
	noErr(t, "forget", repo.db.Exec("DELETE FROM settings").Error)
	noErr(t, "drop column", repo.db.Exec("ALTER TABLE documents DROP COLUMN size").Error)

	var size int64
	again := openRepo(t, path)
	noErr(t, "read size", again.db.Raw("SELECT size FROM documents").Scan(&size).Error)
	if size != 7 {
		t.Errorf("size = %d, want 7 bytes", size)
	}

	// Going through every document is for the first start only.
	noErr(t, "clear size", again.db.Exec("UPDATE documents SET size = 0").Error)
	noErr(t, "read size", openRepo(t, path).db.Raw("SELECT size FROM documents").Scan(&size).Error)
	if size != 0 {
		t.Errorf("size = %d, want no second count", size)
	}
}

func TestPurgeKeepsAYearOfActiveDays(t *testing.T) {
	repo := limitedRepo(t)
	user := seedUser(t, repo, "a@example.com")
	addText(t, repo, user.ID, 1)
	moveDays(t, repo, 401)
	addText(t, repo, user.ID, 1)
	noErr(t, "PurgeExpired", repo.PurgeExpired(t.Context()))

	var users, site []string
	noErr(t, "read days", repo.db.Model(&model.UserDay{}).Pluck("day", &users).Error)
	noErr(t, "read days", repo.db.Model(&model.SiteDay{}).Pluck("day", &site).Error)
	if len(users) != 1 || users[0] != time.Now().UTC().Format("2006-01-02") || len(site) != 2 {
		t.Errorf("user days = %v, site days = %v; want only the old user day gone", users, site)
	}
}
