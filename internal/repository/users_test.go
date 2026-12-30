package repository

import (
	"bytes"
	"encoding/json"
	"testing"
	"time"

	"github.com/jwhumphries/lilt/internal/model"
)

func TestCreateUser(t *testing.T) {
	repo := testRepo(t)
	created := seedUser(t, repo, "  Ada@Example.com ")
	other := seedUser(t, repo, "b@example.com")

	user, err := repo.UserByEmail(t.Context(), "ADA@example.com")
	noErr(t, "UserByEmail", err)
	if user.ID != created.ID || user.Email != "ada@example.com" || user.EmailVerifiedAt != nil {
		t.Errorf("UserByEmail = %+v, want the new unverified user", user)
	}
	if len(user.WebAuthnID) != 64 || bytes.Equal(user.WebAuthnID, other.WebAuthnID) {
		t.Errorf("WebAuthnID = %x, want 64 bytes of its own", user.WebAuthnID)
	}
	_, err = repo.CreateUser(t.Context(), "ada@example.com", "", "hash")
	wantErr(t, "CreateUser with a taken email", err, ErrConflict)
	_, err = repo.UserByEmail(t.Context(), "nobody@example.com")
	wantErr(t, "UserByEmail", err, ErrNotFound)
	_, err = repo.UserByID(t.Context(), 99)
	wantErr(t, "UserByID", err, ErrNotFound)
}

func TestUserJSON(t *testing.T) {
	hash, at := "secret", time.Now()
	user := model.User{ID: 1, Email: "a@example.com", DisplayName: "Ada", PasswordHash: &hash, WebAuthnID: []byte("x"), EmailVerifiedAt: &at}
	for _, v := range []any{user, &user} {
		got, err := json.Marshal(v)
		noErr(t, "Marshal", err)
		if want := `{"id":1,"email":"a@example.com","emailVerified":true,"displayName":"Ada"}`; string(got) != want {
			t.Errorf("json = %s, want %s", got, want)
		}
	}
}

func TestCreateUserWithIdentity(t *testing.T) {
	repo := testRepo(t)
	google := model.Identity{Provider: "google", Subject: "1", Email: "A@example.com"}

	user, err := repo.CreateUserWithIdentity(t.Context(), "Ada", google)
	noErr(t, "CreateUserWithIdentity", err)
	if user.EmailVerifiedAt == nil || user.PasswordHash != nil || user.Email != "a@example.com" {
		t.Errorf("user = %+v, want a verified email and no password", user)
	}
	identity, err := repo.IdentityBySubject(t.Context(), "google", "1")
	noErr(t, "IdentityBySubject", err)
	if identity.User == nil || identity.User.ID != user.ID || !bytes.Equal(identity.User.WebAuthnID, user.WebAuthnID) {
		t.Errorf("identity.User = %+v, want %+v", identity.User, user)
	}

	google.Email = "new@example.com"
	_, err = repo.CreateUserWithIdentity(t.Context(), "Ada", google)
	wantErr(t, "CreateUserWithIdentity with a linked account", err, ErrConflict)
	if n := countRows(t, repo, "users"); n != 1 {
		t.Errorf("%d users, want the failed one rolled back", n)
	}
}

func TestUpdateUser(t *testing.T) {
	repo := testRepo(t)
	ctx := t.Context()
	user := seedUser(t, repo, "a@example.com")
	seedUser(t, repo, "taken@example.com")
	seedToken(t, repo, user, model.PurposeVerify, "v", time.Hour)
	noErr(t, "VerifyEmail", repo.VerifyEmail(ctx, "v"))

	name, same := "Grace", " A@Example.com"
	got, err := repo.UpdateUser(ctx, user.ID, UserUpdate{DisplayName: &name, Email: &same})
	noErr(t, "UpdateUser", err)
	if got.DisplayName != "Grace" || got.EmailVerifiedAt == nil {
		t.Errorf("user = %+v, want the new name and the email still verified", got)
	}

	taken := "taken@example.com"
	_, err = repo.UpdateUser(ctx, user.ID, UserUpdate{Email: &taken})
	wantErr(t, "UpdateUser with a taken email", err, ErrConflict)

	email := "new@example.com"
	_, err = repo.UpdateUser(ctx, user.ID, UserUpdate{Email: &email})
	noErr(t, "UpdateUser", err)
	got, err = repo.UserByID(ctx, user.ID)
	noErr(t, "UserByID", err)
	if got.Email != email || got.EmailVerifiedAt != nil || got.DisplayName != "Grace" || got.PasswordHash == nil {
		t.Errorf("user = %+v, want a new unverified email and the rest kept", got)
	}

	_, err = repo.UpdateUser(ctx, 99, UserUpdate{})
	wantErr(t, "UpdateUser", err, ErrNotFound)
}

func TestDeleteUserCascades(t *testing.T) {
	repo := testRepo(t)
	user := seedEverything(t, repo, "a@example.com")
	seedEverything(t, repo, "b@example.com")

	noErr(t, "DeleteUser", repo.DeleteUser(t.Context(), user.ID))
	for _, table := range tables {
		if n := countRows(t, repo, table); n != 1 {
			t.Errorf("%s has %d rows, want only the other user's", table, n)
		}
	}
	wantErr(t, "DeleteUser again", repo.DeleteUser(t.Context(), user.ID), ErrNotFound)
}

func TestSetPassword(t *testing.T) {
	repo := testRepo(t)
	ctx := t.Context()
	user := seedUser(t, repo, "a@example.com")
	keep := seedSession(t, repo, user.ID, "keep", time.Hour)
	seedSession(t, repo, user.ID, "end", time.Hour)
	seedToken(t, repo, user, model.PurposeReset, "r", time.Hour)

	noErr(t, "SetPassword", repo.SetPassword(ctx, user.ID, "new", keep.ID))
	session, err := repo.SessionByTokenHash(ctx, "keep")
	noErr(t, "SessionByTokenHash", err)
	if session.User.PasswordHash == nil || *session.User.PasswordHash != "new" {
		t.Errorf("password hash = %v, want new", session.User.PasswordHash)
	}
	_, err = repo.SessionByTokenHash(ctx, "end")
	wantErr(t, "the other session", err, ErrNotFound)
	wantErr(t, "ResetPassword with an older link", repo.ResetPassword(ctx, "r", "x"), ErrNotFound)
	wantErr(t, "SetPassword", repo.SetPassword(ctx, 99, "x", 0), ErrNotFound)
}

func TestResetPassword(t *testing.T) {
	repo := testRepo(t)
	ctx := t.Context()
	user := seedUser(t, repo, "a@example.com")
	seedSession(t, repo, user.ID, "s", time.Hour)
	seedToken(t, repo, user, model.PurposeVerify, "v", time.Hour)
	seedToken(t, repo, user, model.PurposeReset, "r", time.Hour)

	wantErr(t, "ResetPassword with a verify token", repo.ResetPassword(ctx, "v", "x"), ErrNotFound)
	noErr(t, "ResetPassword", repo.ResetPassword(ctx, "r", "new"))
	wantErr(t, "ResetPassword again", repo.ResetPassword(ctx, "r", "again"), ErrNotFound)

	user, err := repo.UserByID(ctx, user.ID)
	noErr(t, "UserByID", err)
	if *user.PasswordHash != "new" {
		t.Errorf("password hash = %q, want new", *user.PasswordHash)
	}
	if n := countRows(t, repo, "sessions"); n != 0 {
		t.Errorf("%d sessions, want 0", n)
	}
}

func TestEmailedLinksDieWithTheAddress(t *testing.T) {
	repo := testRepo(t)
	ctx := t.Context()
	user := seedUser(t, repo, "old@example.com")
	seedToken(t, repo, user, model.PurposeVerify, "v", time.Hour)
	seedToken(t, repo, user, model.PurposeReset, "r", time.Hour)
	email := "new@example.com"
	_, err := repo.UpdateUser(ctx, user.ID, UserUpdate{Email: &email})
	noErr(t, "UpdateUser", err)

	wantErr(t, "VerifyEmail", repo.VerifyEmail(ctx, "v"), ErrNotFound)
	wantErr(t, "ResetPassword", repo.ResetPassword(ctx, "r", "x"), ErrNotFound)
	user, err = repo.UserByID(ctx, user.ID)
	noErr(t, "UserByID", err)
	if user.EmailVerifiedAt != nil || *user.PasswordHash != "hash" {
		t.Errorf("user = %+v, want it unchanged", user)
	}
}
