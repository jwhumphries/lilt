package repository

import (
	"encoding/json"
	"errors"
	"path/filepath"
	"sync"
	"testing"
	"time"

	"github.com/jwhumphries/lilt/internal/model"
)

func TestIdentities(t *testing.T) {
	repo := testRepo(t)
	ctx := t.Context()
	user, other := seedUser(t, repo, "a@example.com"), seedUser(t, repo, "b@example.com")
	identity := seedIdentity(t, repo, user.ID, "1")

	_, err := repo.LinkIdentity(ctx, other.ID, model.Identity{Provider: "github", Subject: "1"})
	wantErr(t, "LinkIdentity with a linked account", err, ErrConflict)
	_, err = repo.LinkIdentity(ctx, other.ID, model.Identity{Provider: "google", Subject: "1"})
	noErr(t, "LinkIdentity at another provider", err)
	_, err = repo.LinkIdentity(ctx, 99, model.Identity{Provider: "google", Subject: "2"})
	wantErr(t, "LinkIdentity for a missing user", err, ErrNotFound)

	list, err := repo.ListIdentities(ctx, user.ID)
	noErr(t, "ListIdentities", err)
	if len(list) != 1 || list[0].ID != identity.ID {
		t.Errorf("ListIdentities = %+v, want only %d", list, identity.ID)
	}

	wantErr(t, "UnlinkIdentity by another user", repo.UnlinkIdentity(ctx, other.ID, identity.ID), ErrNotFound)
	noErr(t, "UnlinkIdentity", repo.UnlinkIdentity(ctx, user.ID, identity.ID))
	_, err = repo.IdentityBySubject(ctx, "github", "1")
	wantErr(t, "IdentityBySubject", err, ErrNotFound)
}

func TestPasskeys(t *testing.T) {
	repo := testRepo(t)
	ctx := t.Context()
	user, other := seedUser(t, repo, "a@example.com"), seedUser(t, repo, "b@example.com")
	passkey := seedPasskey(t, repo, user.ID, "cred")

	_, err := repo.AddPasskey(ctx, model.Passkey{UserID: other.ID, CredentialID: []byte("cred"), Data: []byte("{}")})
	wantErr(t, "AddPasskey with a known credential", err, ErrConflict)

	_, err = repo.RenamePasskey(ctx, other.ID, passkey.ID, "Mine")
	wantErr(t, "RenamePasskey by another user", err, ErrNotFound)
	renamed, err := repo.RenamePasskey(ctx, user.ID, passkey.ID, "Phone")
	noErr(t, "RenamePasskey", err)
	if renamed.ID != passkey.ID || renamed.Name != "Phone" || renamed.CreatedAt.IsZero() {
		t.Errorf("RenamePasskey = %+v, want the whole renamed row", renamed)
	}

	noErr(t, "RecordPasskeyUse", repo.RecordPasskeyUse(ctx, passkey.ID, []byte(`{"count":1}`)))
	wantErr(t, "RecordPasskeyUse", repo.RecordPasskeyUse(ctx, 99, nil), ErrNotFound)
	found, err := repo.PasskeyByCredentialID(ctx, []byte("cred"))
	noErr(t, "PasskeyByCredentialID", err)
	if string(found.Data) != `{"count":1}` || found.LastUsedAt == nil || found.User == nil || found.User.ID != user.ID {
		t.Errorf("PasskeyByCredentialID = %+v, want the new data, a last use and the user", found)
	}
	owner, passkeys, err := repo.UserByPasskeyHandle(ctx, user.WebAuthnID)
	noErr(t, "UserByPasskeyHandle", err)
	if owner.ID != user.ID || len(passkeys) != 1 || passkeys[0].ID != passkey.ID {
		t.Errorf("UserByPasskeyHandle = %d with %+v, want %d with their passkey", owner.ID, passkeys, user.ID)
	}
	_, _, err = repo.UserByPasskeyHandle(ctx, []byte("nope"))
	wantErr(t, "UserByPasskeyHandle", err, ErrNotFound)
	_, err = repo.PasskeyByCredentialID(ctx, []byte("nope"))
	wantErr(t, "PasskeyByCredentialID", err, ErrNotFound)

	wantErr(t, "DeletePasskey by another user", repo.DeletePasskey(ctx, other.ID, passkey.ID), ErrNotFound)
	noErr(t, "DeletePasskey", repo.DeletePasskey(ctx, user.ID, passkey.ID))
	list, err := repo.ListPasskeys(ctx, user.ID)
	noErr(t, "ListPasskeys", err)
	if list == nil || len(list) != 0 {
		t.Errorf("ListPasskeys = %#v, want an empty slice", list)
	}
}

func TestPasskeyLimit(t *testing.T) {
	repo := openRepo(t, filepath.Join(t.TempDir(), "test.db"))
	user, other := seedUser(t, repo, "a@example.com"), seedUser(t, repo, "b@example.com")
	for i := range MaxPasskeys - 1 {
		seedPasskey(t, repo, user.ID, string(rune('a'+i)))
	}
	errs := make([]error, 5)
	var wg sync.WaitGroup
	for i := range errs {
		wg.Go(func() {
			_, errs[i] = repo.AddPasskey(t.Context(), model.Passkey{UserID: user.ID, CredentialID: []byte{byte(i)}, Data: []byte("{}")})
		})
	}
	wg.Wait()
	added := 0
	for _, err := range errs {
		if err == nil {
			added++
		} else if !errors.Is(err, ErrPasskeyLimit) {
			t.Errorf("AddPasskey over the limit = %v, want ErrPasskeyLimit", err)
		}
	}
	if added != 1 {
		t.Errorf("added %d passkeys at once, want only the last one allowed", added)
	}
	seedPasskey(t, repo, other.ID, "other")
}

func TestLoginJSONHidesCredentials(t *testing.T) {
	at := time.Date(2030, 1, 2, 3, 4, 5, 0, time.UTC)
	for want, v := range map[string]any{
		`{"id":1,"createdAt":"2030-01-02T03:04:05Z","provider":"github","email":"a@example.com"}`: model.Identity{
			ID: 1, CreatedAt: at, UserID: 2, User: &model.User{}, Provider: "github", Subject: "9", Email: "a@example.com",
		},
		`{"id":1,"createdAt":"2030-01-02T03:04:05Z","name":"Phone","lastUsedAt":null}`: model.Passkey{
			ID: 1, CreatedAt: at, UserID: 2, CredentialID: []byte("c"), Name: "Phone", Data: []byte("d"),
		},
		`{}`: []any{model.Session{TokenHash: "h"}, model.EmailToken{TokenHash: "h"}, model.Ceremony{TokenHash: "h", Data: []byte("d")}},
	} {
		values, ok := v.([]any)
		if !ok {
			values = []any{v}
		}
		for _, value := range values {
			got, err := json.Marshal(value)
			noErr(t, "Marshal", err)
			if string(got) != want {
				t.Errorf("%T json = %s, want %s", value, got, want)
			}
		}
	}
}

func TestLastWayInIsKept(t *testing.T) {
	repo := testRepo(t)
	ctx := t.Context()
	user := seedUser(t, repo, "a@example.com")
	// Someone else's logins must not count.
	seedEverything(t, repo, "b@example.com")

	wantErr(t, "RemovePassword as the only login", repo.RemovePassword(ctx, user.ID), ErrLastLogin)

	passkey := seedPasskey(t, repo, user.ID, "cred")
	noErr(t, "RemovePassword", repo.RemovePassword(ctx, user.ID))
	noErr(t, "RemovePassword with none set", repo.RemovePassword(ctx, user.ID))
	wantErr(t, "DeletePasskey as the only login", repo.DeletePasskey(ctx, user.ID, passkey.ID), ErrLastLogin)

	identity := seedIdentity(t, repo, user.ID, "1")
	noErr(t, "DeletePasskey", repo.DeletePasskey(ctx, user.ID, passkey.ID))
	wantErr(t, "UnlinkIdentity as the only login", repo.UnlinkIdentity(ctx, user.ID, identity.ID), ErrLastLogin)

	noErr(t, "SetPassword", repo.SetPassword(ctx, user.ID, "hash", 0))
	noErr(t, "UnlinkIdentity", repo.UnlinkIdentity(ctx, user.ID, identity.ID))
	wantErr(t, "RemovePassword", repo.RemovePassword(ctx, 99), ErrNotFound)
}

func TestLastWayInSurvivesARace(t *testing.T) {
	repo := openRepo(t, filepath.Join(t.TempDir(), "test.db"))
	ctx := t.Context()
	for i := range 20 {
		name := string(rune('a' + i))
		user := seedUser(t, repo, name+"@example.com")
		passkey := seedPasskey(t, repo, user.ID, name)

		errs := make([]error, 2)
		var wg sync.WaitGroup
		wg.Go(func() { errs[0] = repo.RemovePassword(ctx, user.ID) })
		wg.Go(func() { errs[1] = repo.DeletePasskey(ctx, user.ID, passkey.ID) })
		wg.Wait()

		if (errs[0] == nil) == (errs[1] == nil) || !errors.Is(errors.Join(errs...), ErrLastLogin) {
			t.Fatalf("errors = %v, want exactly one ErrLastLogin", errs)
		}
	}
}

func TestClaimUser(t *testing.T) {
	repo := testRepo(t)
	ctx := t.Context()
	squatter := seedEverything(t, repo, "victim@example.com")
	seedEverything(t, repo, "b@example.com")
	google := model.Identity{Provider: "google", Subject: "victim", Email: "Victim@example.com"}

	user, err := repo.ClaimUser(ctx, squatter.ID, google)
	noErr(t, "ClaimUser", err)
	stored, err := repo.UserByID(ctx, squatter.ID)
	noErr(t, "UserByID", err)
	for _, u := range []model.User{user, stored} {
		if u.ID != squatter.ID || u.PasswordHash != nil || u.EmailVerifiedAt == nil {
			t.Errorf("user = %+v, want no password and a verified email", u)
		}
	}
	identities, err := repo.ListIdentities(ctx, squatter.ID)
	noErr(t, "ListIdentities", err)
	if len(identities) != 1 || identities[0].Provider != "google" {
		t.Errorf("identities = %+v, want only the proven one", identities)
	}
	for _, table := range []string{"passkeys", "sessions", "email_tokens", "ceremonies"} {
		if n := countRows(t, repo, table); n != 1 {
			t.Errorf("%s has %d rows, want only the other user's", table, n)
		}
	}
	if n := countRows(t, repo, "documents"); n != 2 {
		t.Errorf("%d documents, want both kept", n)
	}

	google.Subject = "again"
	_, err = repo.ClaimUser(ctx, squatter.ID, google)
	wantErr(t, "ClaimUser on a verified user", err, ErrConflict)
}

func TestClaimUserRollsBack(t *testing.T) {
	repo := testRepo(t)
	ctx := t.Context()
	user := seedEverything(t, repo, "victim@example.com")
	other := seedUser(t, repo, "b@example.com")
	taken := seedIdentity(t, repo, other.ID, "taken")

	_, err := repo.ClaimUser(ctx, user.ID, model.Identity{Provider: taken.Provider, Subject: taken.Subject, Email: user.Email})
	wantErr(t, "ClaimUser with a linked account", err, ErrConflict)
	_, err = repo.ClaimUser(ctx, user.ID, model.Identity{Provider: "google", Subject: "1", Email: "else@example.com"})
	wantErr(t, "ClaimUser with another email", err, ErrConflict)

	stored, err := repo.UserByID(ctx, user.ID)
	noErr(t, "UserByID", err)
	if stored.PasswordHash == nil || stored.EmailVerifiedAt != nil {
		t.Errorf("user = %+v, want it unchanged", stored)
	}
	for _, table := range []string{"passkeys", "sessions", "email_tokens", "ceremonies"} {
		if n := countRows(t, repo, table); n != 1 {
			t.Errorf("%s has %d rows, want 1", table, n)
		}
	}
}
