package repository

import (
	"encoding/json"
	"math"
	"path/filepath"
	"slices"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/jwhumphries/lilt/internal/model"
)

func tagNames(tags []model.Tag) []string {
	names := []string{}
	for _, tag := range tags {
		names = append(names, tag.Name)
	}
	return names
}

func TestCreateDocument(t *testing.T) {
	repo := testRepo(t)
	ctx := t.Context()
	user, other := seedUser(t, repo, "a@example.com"), seedUser(t, repo, "b@example.com")
	input := NewDocument{Title: "Song", Content: "[Verse]\nHold the light\n\nLet go", Scratchpad: "ideas", ClientKey: "k"}

	doc, created, err := repo.CreateDocument(ctx, user.ID, input)
	noErr(t, "CreateDocument", err)
	if !created || doc.ID == 0 || doc.Revision != 1 || doc.WordCount != 5 || doc.LineCount != 2 || doc.Tags == nil {
		t.Errorf("CreateDocument = %+v, %v; want a new document with 5 words and 2 lines", doc, created)
	}

	input.Content = "changed"
	again, created, err := repo.CreateDocument(ctx, user.ID, input)
	noErr(t, "CreateDocument again", err)
	if created || again.ID != doc.ID || again.Content != doc.Content || again.Scratchpad != "ideas" {
		t.Errorf("CreateDocument again = %+v, %v; want the first document", again, created)
	}

	theirs, created, err := repo.CreateDocument(ctx, other.ID, input)
	noErr(t, "CreateDocument by another user", err)
	if !created || theirs.ID == doc.ID {
		t.Error("another user's client key matched, want a new document")
	}
	for range 2 {
		if _, created, err := repo.CreateDocument(ctx, user.ID, NewDocument{}); err != nil || !created {
			t.Errorf("CreateDocument without a key = %v, %v; want a new document", created, err)
		}
	}
	_, _, err = repo.CreateDocument(ctx, 99, NewDocument{})
	wantErr(t, "CreateDocument for a missing user", err, ErrNotFound)
}

func TestClientKeyIsIdempotentUnderConcurrency(t *testing.T) {
	repo := openRepo(t, filepath.Join(t.TempDir(), "test.db"))
	user := seedUser(t, repo, "a@example.com")
	ctx := t.Context()

	var created atomic.Int32
	var wg sync.WaitGroup
	for range 10 {
		wg.Go(func() {
			_, isNew, err := repo.CreateDocument(ctx, user.ID, NewDocument{ClientKey: "k"})
			if err != nil {
				t.Errorf("CreateDocument: %v", err)
			}
			if isNew {
				created.Add(1)
			}
		})
	}
	wg.Wait()
	if n := countRows(t, repo, "documents"); n != 1 || created.Load() != 1 {
		t.Errorf("%d documents, %d reported new; want 1 and 1", n, created.Load())
	}
}

func TestListDocuments(t *testing.T) {
	repo := testRepo(t)
	ctx := t.Context()
	user, other := seedUser(t, repo, "a@example.com"), seedUser(t, repo, "b@example.com")

	docs, err := repo.ListDocuments(ctx, user.ID)
	noErr(t, "ListDocuments", err)
	if docs == nil || len(docs) != 0 {
		t.Errorf("ListDocuments = %#v, want an empty slice", docs)
	}

	first := seedDocument(t, repo, user.ID, "first")
	seedDocument(t, repo, user.ID, "second")
	seedDocument(t, repo, other.ID, "theirs")
	tagIDs := []uint{seedTag(t, repo, user.ID, "winter").ID, seedTag(t, repo, user.ID, "Folk").ID}
	_, err = repo.PatchDocument(ctx, user.ID, first.ID, DocumentPatch{TagIDs: &tagIDs})
	noErr(t, "PatchDocument", err)

	docs, err = repo.ListDocuments(ctx, user.ID)
	noErr(t, "ListDocuments", err)
	if len(docs) != 2 || docs[0].Title != "first" || docs[1].Title != "second" {
		t.Fatalf("ListDocuments = %+v, want the last changed first", docs)
	}
	if got := tagNames(docs[0].Tags); !slices.Equal(got, []string{"Folk", "winter"}) || docs[1].Tags == nil {
		t.Errorf("tags = %v and %v, want [Folk winter] and an empty slice", got, docs[1].Tags)
	}
	if docs[0].WordCount != 3 || docs[0].LineCount != 1 {
		t.Errorf("counts = %d, %d; want 3, 1", docs[0].WordCount, docs[0].LineCount)
	}
}

func TestDocumentJSON(t *testing.T) {
	at := time.Date(2030, 1, 2, 3, 4, 5, 0, time.UTC)
	key, color := "k", 2
	doc := model.Document{
		DocumentSummary: model.DocumentSummary{
			ID: 1, CreatedAt: at, UpdatedAt: at, Title: "T", Description: "D", WordCount: 3, LineCount: 1,
			Tags: []model.Tag{{ID: 4, UserID: 9, Name: "Folk", Color: &color}, {ID: 5, Name: "Old"}},
		},
		UserID: 9, ClientKey: &key, RhymeScheme: "AABB", Revision: 2, Content: "C", Scratchpad: "S",
	}
	got, err := json.Marshal(doc)
	noErr(t, "Marshal", err)
	want := `{"id":1,"createdAt":"2030-01-02T03:04:05Z","updatedAt":"2030-01-02T03:04:05Z","title":"T","description":"D",` +
		`"wordCount":3,"lineCount":1,"tags":[{"id":4,"name":"Folk","color":2},{"id":5,"name":"Old","color":null}],` +
		`"rhymeScheme":"AABB","revision":2,"content":"C","scratchpad":"S"}`
	if string(got) != want {
		t.Errorf("json = %s\nwant   %s", got, want)
	}
}

func TestSaveDocument(t *testing.T) {
	repo := testRepo(t)
	ctx := t.Context()
	user := seedUser(t, repo, "a@example.com")
	doc := seedDocument(t, repo, user.ID, "Song")

	saved, err := repo.SaveDocument(ctx, user.ID, doc.ID, DocumentText{Title: "New", Content: "one two", Scratchpad: "s", Revision: 1})
	noErr(t, "SaveDocument", err)
	if saved.Revision != 2 || saved.Title != "New" || saved.WordCount != 2 || saved.LineCount != 1 || !saved.UpdatedAt.After(doc.UpdatedAt) {
		t.Errorf("SaveDocument = %+v, want revision 2 with new text, counts and time", saved)
	}

	current, err := repo.SaveDocument(ctx, user.ID, doc.ID, DocumentText{Content: "stale", Revision: 1})
	wantErr(t, "SaveDocument from a stale revision", err, ErrConflict)
	if current.Revision != 2 || current.Content != "one two" {
		t.Errorf("conflict document = %+v, want the stored one", current)
	}

	saved, err = repo.SaveDocument(ctx, user.ID, doc.ID, DocumentText{Revision: 2})
	noErr(t, "SaveDocument with empty text", err)
	if saved.Title != "" || saved.Content != "" || saved.Scratchpad != "" || saved.WordCount != 0 || saved.LineCount != 0 {
		t.Errorf("SaveDocument = %+v, want everything emptied", saved)
	}
}

func TestDocumentsBelongToTheirUser(t *testing.T) {
	repo := testRepo(t)
	ctx := t.Context()
	user, other := seedUser(t, repo, "a@example.com"), seedUser(t, repo, "b@example.com")
	doc := seedDocument(t, repo, user.ID, "Song")
	text := "x"

	_, err := repo.GetDocument(ctx, other.ID, doc.ID)
	wantErr(t, "GetDocument", err, ErrNotFound)
	got, err := repo.SaveDocument(ctx, other.ID, doc.ID, DocumentText{Revision: 1})
	wantErr(t, "SaveDocument", err, ErrNotFound)
	if got.ID != 0 {
		t.Errorf("SaveDocument returned another user's document: %+v", got)
	}
	_, err = repo.PatchDocument(ctx, other.ID, doc.ID, DocumentPatch{Description: &text})
	wantErr(t, "PatchDocument", err, ErrNotFound)
	_, err = repo.PatchDocument(ctx, other.ID, doc.ID, DocumentPatch{TagIDs: &[]uint{}})
	wantErr(t, "PatchDocument with tags", err, ErrNotFound)
	_, err = repo.DuplicateDocument(ctx, other.ID, doc.ID)
	wantErr(t, "DuplicateDocument", err, ErrNotFound)
	wantErr(t, "DeleteDocument", repo.DeleteDocument(ctx, other.ID, doc.ID), ErrNotFound)

	same, err := repo.GetDocument(ctx, user.ID, doc.ID)
	noErr(t, "GetDocument", err)
	if same.Revision != 1 || same.Description != "" || same.Content != doc.Content {
		t.Errorf("document = %+v, want it unchanged", same)
	}
	noErr(t, "DeleteDocument", repo.DeleteDocument(ctx, user.ID, doc.ID))
	wantErr(t, "DeleteDocument again", repo.DeleteDocument(ctx, user.ID, doc.ID), ErrNotFound)
}

func TestPatchDocument(t *testing.T) {
	repo := testRepo(t)
	ctx := t.Context()
	user, other := seedUser(t, repo, "a@example.com"), seedUser(t, repo, "b@example.com")
	doc := seedDocument(t, repo, user.ID, "Song")
	folk, winter := seedTag(t, repo, user.ID, "Folk"), seedTag(t, repo, user.ID, "Winter")
	theirs := seedTag(t, repo, other.ID, "Theirs")
	description, scheme, lost := "About light", "AABB", "lost"

	got, err := repo.PatchDocument(ctx, user.ID, doc.ID, DocumentPatch{
		Description: &description, RhymeScheme: &scheme, TagIDs: &[]uint{winter.ID, folk.ID, winter.ID},
	})
	noErr(t, "PatchDocument", err)
	if got.Description != description || got.RhymeScheme != scheme || got.Revision != 1 || got.Content != doc.Content {
		t.Errorf("PatchDocument = %+v, want new details and the same text and revision", got)
	}
	if names := tagNames(got.Tags); !slices.Equal(names, []string{"Folk", "Winter"}) {
		t.Errorf("tags = %v, want [Folk Winter]", names)
	}

	_, err = repo.PatchDocument(ctx, user.ID, doc.ID, DocumentPatch{Description: &lost, TagIDs: &[]uint{folk.ID, theirs.ID}})
	wantErr(t, "PatchDocument with another user's tag", err, ErrNotFound)

	unknown := []uint{math.MaxUint}
	for id := range uint(40_000) {
		unknown = append(unknown, id+1000)
	}
	_, err = repo.PatchDocument(ctx, user.ID, doc.ID, DocumentPatch{TagIDs: &unknown})
	wantErr(t, "PatchDocument with more tags than SQLite takes parameters", err, ErrNotFound)

	got, err = repo.PatchDocument(ctx, user.ID, doc.ID, DocumentPatch{})
	noErr(t, "PatchDocument with nothing", err)
	if got.Description != description || len(got.Tags) != 2 {
		t.Errorf("document = %+v, want the failed patch rolled back", got)
	}

	got, err = repo.PatchDocument(ctx, user.ID, doc.ID, DocumentPatch{TagIDs: &[]uint{}})
	noErr(t, "PatchDocument clearing tags", err)
	if len(got.Tags) != 0 || got.Description != description {
		t.Errorf("document = %+v, want no tags and the description kept", got)
	}
}

func TestDuplicateDocument(t *testing.T) {
	repo := testRepo(t)
	ctx := t.Context()
	user := seedUser(t, repo, "a@example.com")
	doc, _, err := repo.CreateDocument(ctx, user.ID, NewDocument{Title: "Song", Content: "one two", Scratchpad: "s", ClientKey: "k"})
	noErr(t, "CreateDocument", err)
	_, err = repo.SaveDocument(ctx, user.ID, doc.ID, DocumentText{Title: "Song", Content: "one two", Scratchpad: "s", Revision: 1})
	noErr(t, "SaveDocument", err)
	scheme := "AB"
	tag := seedTag(t, repo, user.ID, "Folk")
	_, err = repo.PatchDocument(ctx, user.ID, doc.ID, DocumentPatch{RhymeScheme: &scheme, TagIDs: &[]uint{tag.ID}})
	noErr(t, "PatchDocument", err)

	duplicate, err := repo.DuplicateDocument(ctx, user.ID, doc.ID)
	noErr(t, "DuplicateDocument", err)
	got, err := repo.GetDocument(ctx, user.ID, duplicate.ID)
	noErr(t, "GetDocument", err)
	if got.ID == doc.ID || got.Title != "Song" || got.Content != "one two" || got.Scratchpad != "s" ||
		got.RhymeScheme != "AB" || got.WordCount != 2 || got.LineCount != 1 || got.Revision != 1 || got.ClientKey != nil {
		t.Errorf("duplicate = %+v, want the same details at revision 1 with no client key", got)
	}
	if names := tagNames(got.Tags); !slices.Equal(names, []string{"Folk"}) {
		t.Errorf("tags = %v, want [Folk]", names)
	}
}
