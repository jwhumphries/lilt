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

func TestResetPasswordOfAnUnverifiedEmailRemovesOtherLogins(t *testing.T) {
	repo := testRepo(t)
	ctx := t.Context()
	user := seedEverything(t, repo, "victim@example.com")
	seedEverything(t, repo, "b@example.com")
	seedToken(t, repo, user, model.PurposeReset, "r", time.Hour)

	noErr(t, "ResetPassword", repo.ResetPassword(ctx, "r", "new"))
	user, err := repo.UserByID(ctx, user.ID)
	noErr(t, "UserByID", err)
	if user.EmailVerifiedAt == nil || user.PasswordHash == nil || *user.PasswordHash != "new" {
		t.Errorf("user = %+v, want a verified email and the new password", user)
	}
	for _, table := range []string{"passkeys", "identities", "sessions", "email_tokens", "ceremonies"} {
		if n := countRows(t, repo, table); n != 1 {
			t.Errorf("%s has %d rows, want only the other user's", table, n)
		}
	}
	if n := countRows(t, repo, "documents"); n != 2 {
		t.Errorf("%d documents, want both kept", n)
	}
}

func TestResetPasswordOfAVerifiedEmailKeepsOtherLogins(t *testing.T) {
	repo := testRepo(t)
	ctx := t.Context()
	user := seedUser(t, repo, "a@example.com")
	seedToken(t, repo, user, model.PurposeVerify, "v", time.Hour)
	noErr(t, "VerifyEmail", repo.VerifyEmail(ctx, "v"))
	seedPasskey(t, repo, user.ID, "cred")
	seedIdentity(t, repo, user.ID, "1")
	seedSession(t, repo, user.ID, "s", time.Hour)
	seedToken(t, repo, user, model.PurposeReset, "r", time.Hour)

	noErr(t, "ResetPassword", repo.ResetPassword(ctx, "r", "new"))
	for table, want := range map[string]int{"passkeys": 1, "identities": 1, "sessions": 0} {
		if n := countRows(t, repo, table); n != want {
			t.Errorf("%s has %d rows, want %d", table, n, want)
		}
	}
}

func TestNewPasswordCancelsAnEmailChange(t *testing.T) {
	for name, change := range map[string]func(*Repo, model.User) error{
		"SetPassword":   func(r *Repo, u model.User) error { return r.SetPassword(t.Context(), u.ID, "new", 0) },
		"ResetPassword": func(r *Repo, _ model.User) error { return r.ResetPassword(t.Context(), "r", "new") },
	} {
		for _, tt := range []struct {
			email string
			want  error
		}{{"thief@example.com", ErrNotFound}, {"a@example.com", nil}} {
			repo := testRepo(t)
			user := seedUser(t, repo, "a@example.com")
			seedToken(t, repo, user, model.PurposeVerify, "first", time.Hour)
			noErr(t, "VerifyEmail", repo.VerifyEmail(t.Context(), "first"))
			seedToken(t, repo, user, model.PurposeReset, "r", time.Hour)
			user.Email = tt.email
			seedToken(t, repo, user, model.PurposeVerify, "v", time.Hour)

			noErr(t, name, change(repo, user))
			wantErr(t, name+", then VerifyEmail for "+tt.email, repo.VerifyEmail(t.Context(), "v"), tt.want)
		}
	}
}

func TestHeldEmailChange(t *testing.T) {
	repo := testRepo(t)
	ctx := t.Context()
	user := seedUser(t, repo, "old@example.com")
	seedUser(t, repo, "taken@example.com")
	seedToken(t, repo, user, model.PurposeVerify, "signup", time.Hour)
	hold := func(hash, email string) error {
		_, err := repo.UpdateUser(ctx, user.ID, UserUpdate{VerifyToken: &model.EmailToken{
			TokenHash: hash, Email: email, ExpiresAt: time.Now().Add(time.Hour),
		}})
		return err
	}
	wantEmail := func(email string, verified bool) {
		t.Helper()
		got, err := repo.UserByID(ctx, user.ID)
		noErr(t, "UserByID", err)
		if got.Email != email || (got.EmailVerifiedAt != nil) != verified {
			t.Errorf("user = %+v, want %s, verified %v", got, email, verified)
		}
	}

	wantErr(t, "UpdateUser with a taken email", hold("t", "Taken@example.com"), ErrConflict)
	noErr(t, "UpdateUser", hold("first", "first@example.com"))
	noErr(t, "UpdateUser", hold("second", "Second@example.com"))
	wantEmail("old@example.com", false)
	for _, hash := range []string{"t", "signup", "first"} {
		wantErr(t, "VerifyEmail "+hash, repo.VerifyEmail(ctx, hash), ErrNotFound)
	}
	noErr(t, "VerifyEmail", repo.VerifyEmail(ctx, "second"))
	wantErr(t, "VerifyEmail again", repo.VerifyEmail(ctx, "second"), ErrNotFound)
	wantEmail("second@example.com", true)

	noErr(t, "UpdateUser", hold("raced", "raced@example.com"))
	seedUser(t, repo, "raced@example.com")
	wantErr(t, "VerifyEmail with an email taken since", repo.VerifyEmail(ctx, "raced"), ErrConflict)
	wantEmail("second@example.com", true)

	noErr(t, "UpdateUser", hold("undone", "undone@example.com"))
	current := "second@example.com"
	_, err := repo.UpdateUser(ctx, user.ID, UserUpdate{Email: &current})
	noErr(t, "UpdateUser", err)
	wantErr(t, "VerifyEmail after keeping the email", repo.VerifyEmail(ctx, "undone"), ErrNotFound)
	wantEmail("second@example.com", true)
}

func TestKeepingTheEmailKeepsItsVerifyLink(t *testing.T) {
	repo := testRepo(t)
	ctx := t.Context()
	user := seedUser(t, repo, "a@example.com")
	seedToken(t, repo, user, model.PurposeVerify, "v", time.Hour)
	_, err := repo.UpdateUser(ctx, user.ID, UserUpdate{Email: &user.Email})
	noErr(t, "UpdateUser", err)
	noErr(t, "VerifyEmail", repo.VerifyEmail(ctx, "v"))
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
