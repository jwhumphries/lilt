package repository

import (
	"slices"
	"testing"
)

func TestTags(t *testing.T) {
	repo := testRepo(t)
	ctx := t.Context()
	user, other := seedUser(t, repo, "a@example.com"), seedUser(t, repo, "b@example.com")
	color := 3
	winter, err := repo.CreateTag(ctx, user.ID, "winter", &color)
	noErr(t, "CreateTag", err)
	seedTag(t, repo, user.ID, "Folk")

	_, err = repo.CreateTag(ctx, user.ID, "WINTER", nil)
	wantErr(t, "CreateTag differing only by case", err, ErrConflict)
	seedTag(t, repo, other.ID, "Winter")

	tags, err := repo.ListTags(ctx, user.ID)
	noErr(t, "ListTags", err)
	if names := tagNames(tags); !slices.Equal(names, []string{"Folk", "winter"}) {
		t.Errorf("ListTags = %v, want [Folk winter]", names)
	}

	name, taken := "Winter", "FOLK"
	got, err := repo.UpdateTag(ctx, user.ID, winter.ID, TagPatch{Name: &name})
	noErr(t, "UpdateTag to its own name in another case", err)
	if got.Name != "Winter" || got.Color == nil || *got.Color != 3 {
		t.Errorf("UpdateTag = %+v, want the new name and the color kept", got)
	}
	_, err = repo.UpdateTag(ctx, user.ID, winter.ID, TagPatch{Name: &taken})
	wantErr(t, "UpdateTag to a taken name", err, ErrConflict)
	_, err = repo.UpdateTag(ctx, user.ID, winter.ID, TagPatch{SetColor: true})
	noErr(t, "UpdateTag clearing the color", err)
	tags, err = repo.ListTags(ctx, user.ID)
	noErr(t, "ListTags", err)
	if tags[1].Name != "Winter" || tags[1].Color != nil {
		t.Errorf("tag = %+v, want Winter with no color", tags[1])
	}

	_, err = repo.UpdateTag(ctx, other.ID, winter.ID, TagPatch{Name: &name})
	wantErr(t, "UpdateTag by another user", err, ErrNotFound)
	wantErr(t, "DeleteTag by another user", repo.DeleteTag(ctx, other.ID, winter.ID), ErrNotFound)
}

func TestTagNamesConflictInAnyAlphabet(t *testing.T) {
	repo := testRepo(t)
	ctx := t.Context()
	user := seedUser(t, repo, "a@example.com")
	seedTag(t, repo, user.ID, "Été")
	other := seedTag(t, repo, user.ID, "Folk")
	name := "ÉTÉ"

	_, err := repo.CreateTag(ctx, user.ID, name, nil)
	wantErr(t, "CreateTag", err, ErrConflict)
	_, err = repo.UpdateTag(ctx, user.ID, other.ID, TagPatch{Name: &name})
	wantErr(t, "UpdateTag", err, ErrConflict)
}

func TestDeleteTagKeepsTheDocument(t *testing.T) {
	repo := testRepo(t)
	ctx := t.Context()
	user := seedUser(t, repo, "a@example.com")
	doc, tag := seedDocument(t, repo, user.ID, "Song"), seedTag(t, repo, user.ID, "Folk")
	_, err := repo.PatchDocument(ctx, user.ID, doc.ID, DocumentPatch{TagIDs: &[]uint{tag.ID}})
	noErr(t, "PatchDocument", err)

	noErr(t, "DeleteTag", repo.DeleteTag(ctx, user.ID, tag.ID))
	got, err := repo.GetDocument(ctx, user.ID, doc.ID)
	noErr(t, "GetDocument", err)
	if len(got.Tags) != 0 || countRows(t, repo, "document_tags") != 0 {
		t.Errorf("tags = %v, want none", got.Tags)
	}
}
