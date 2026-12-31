package handlers

import (
	"bytes"
	"context"
	"errors"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/jwhumphries/app-base/auth"

	"github.com/jwhumphries/lilt/internal/mail"
	"github.com/jwhumphries/lilt/internal/model"
	"github.com/jwhumphries/lilt/internal/repository"
)

func TestReset(t *testing.T) {
	app := newAccountApp(t, true)
	cookie, verifyToken := app.signup(t, "ann@lilt.test")
	app.verify(t, http.StatusNoContent, verifyToken)
	user := app.user(t, "ann@lilt.test")
	app.linkIdentity(t, user.ID)

	token := app.resetLink(t, "ann@lilt.test")
	app.reset(t, http.StatusUnprocessableEntity, token, "short")
	app.reset(t, http.StatusNoContent, token, "a new password")
	app.reset(t, http.StatusBadRequest, token, "another password")
	app.reset(t, http.StatusBadRequest, "nonsense", "another password")
	app.reset(t, http.StatusBadRequest, app.expiredToken(t, user.ID, model.PurposeReset, user.Email), "another password")

	app.want(t, http.StatusUnauthorized, http.MethodGet, "/api/me", cookie, nil)
	app.login(t, http.StatusUnauthorized, "ann@lilt.test", testPassword)
	cookie = app.login(t, http.StatusOK, "ann@lilt.test", "a new password")
	logins := decode[object](t, send(t, app.e, http.MethodGet, "/api/me/logins", cookie), http.StatusOK)
	if identities, ok := logins["identities"].([]any); !ok || len(identities) != 1 {
		t.Errorf("logins = %v, want the linked account of a verified user kept", logins)
	}
}

func TestResetOfAnUnverifiedEmailRemovesWhatWasThere(t *testing.T) {
	app := newAccountApp(t, true)
	ctx := t.Context()
	squatter, verifyToken := app.signup(t, "victim@lilt.test")
	user := app.user(t, "victim@lilt.test")
	app.linkIdentity(t, user.ID)
	if _, err := app.api.Repo.AddPasskey(ctx, model.Passkey{UserID: user.ID, CredentialID: []byte("c"), Data: []byte("{}")}); err != nil {
		t.Fatalf("add passkey: %v", err)
	}
	if _, err := app.api.Repo.CreateCeremony(ctx, model.Ceremony{
		UserID: &user.ID, TokenHash: "ceremony", Data: []byte("{}"), ExpiresAt: time.Now().Add(time.Hour),
	}); err != nil {
		t.Fatalf("create ceremony: %v", err)
	}
	other := app.resetLink(t, "victim@lilt.test")

	app.reset(t, http.StatusNoContent, app.resetLink(t, "victim@lilt.test"), "a new password")

	app.want(t, http.StatusUnauthorized, http.MethodGet, "/api/me", squatter, nil)
	app.verify(t, http.StatusBadRequest, verifyToken)
	app.reset(t, http.StatusBadRequest, other, "another password")
	if _, err := app.api.Repo.ConsumeCeremony(ctx, "ceremony"); !errors.Is(err, repository.ErrNotFound) {
		t.Errorf("ConsumeCeremony = %v, want it gone", err)
	}
	cookie := app.login(t, http.StatusOK, "victim@lilt.test", "a new password")
	app.wantBody(t, `{"hasPassword":true,"identities":[],"passkeys":[]}`, "/api/me/logins", cookie)
	app.wantBody(t, `{"id":1,"email":"victim@lilt.test","emailVerified":true,"displayName":"Ann","admin":false}`, "/api/me", cookie)
}

func TestResetDoesNotRevealAccounts(t *testing.T) {
	app := newAccountApp(t, true)
	app.signup(t, "ann@lilt.test")
	release := make(chan struct{})
	app.api.Mail = mail.NewOutbox(app.api.Logger, func(_ context.Context, msg mail.Message) error {
		<-release
		app.sent <- msg
		return nil
	})

	// Both are answered while the mail is stuck.
	for _, email := range []string{"nobody@lilt.test", "ann@lilt.test"} {
		rec := app.want(t, http.StatusNoContent, http.MethodPost, "/api/auth/reset", nil, object{"email": email})
		if rec.Body.Len() != 0 {
			t.Errorf("%s: body = %s, want none", email, rec.Body)
		}
	}
	close(release)
	app.api.Mail.Close()
	app.link(t, "ann@lilt.test", "/reset/confirm")

	// A full outbox does not show either.
	app.want(t, http.StatusNoContent, http.MethodPost, "/api/auth/reset", nil, object{"email": "ann@lilt.test"})
	app.want(t, http.StatusUnprocessableEntity, http.MethodPost, "/api/auth/reset", nil, object{"email": "ann"})
}

func TestResendVerification(t *testing.T) {
	app := newAccountApp(t, true)
	cookie, first := app.signup(t, "ann@lilt.test")
	app.want(t, http.StatusNoContent, http.MethodPost, "/api/me/verify", cookie, nil)
	second := app.link(t, "ann@lilt.test", "/verify")
	app.verify(t, http.StatusBadRequest, first)
	app.verify(t, http.StatusNoContent, second)
	app.want(t, http.StatusConflict, http.MethodPost, "/api/me/verify", cookie, nil)
}

func TestResetMailIsLimitedPerRecipient(t *testing.T) {
	app := newAccountApp(t, true)
	var logs bytes.Buffer
	app.api.Logger = slog.New(slog.NewTextHandler(&logs, nil))
	app.signup(t, "ann@lilt.test")
	app.signup(t, "bob@lilt.test")
	var last string
	for range 5 {
		last = app.resetLink(t, "ann@lilt.test")
	}
	if logs.Len() != 0 {
		t.Errorf("logs = %s, want none within the limit", &logs)
	}
	app.want(t, http.StatusNoContent, http.MethodPost, "/api/auth/reset", nil, object{"email": "Ann@lilt.test"})
	if got := logs.String(); !strings.Contains(got, "dropping reset mail") || strings.Contains(got, "lilt.test") {
		t.Errorf("logs = %q, want the drop without the address", got)
	}
	// The next mail is bob's, so ann got none.
	app.resetLink(t, "bob@lilt.test")
	app.reset(t, http.StatusNoContent, last, "a new password")
}

func TestVerifyMailIsLimitedPerUser(t *testing.T) {
	app := newAccountApp(t, true)
	cookie, _ := app.signup(t, "ann@lilt.test")
	other, _ := app.signup(t, "bob@lilt.test")
	user := app.user(t, "ann@lilt.test")
	for range 5 {
		if !app.api.allowMail(strconv.FormatUint(uint64(user.ID), 10)) {
			t.Fatal("limited within the burst")
		}
	}
	pending, row := newEmailToken(user.ID, model.PurposeVerify, "new@lilt.test")
	if _, err := app.api.Repo.CreateEmailToken(t.Context(), row); err != nil {
		t.Fatalf("create email token: %v", err)
	}

	message := "too many emails: wait a few minutes, then try again"
	wantMessage(t, "resend", sendJSON(t, app.e, http.MethodPost, "/api/me/verify", cookie, nil), http.StatusTooManyRequests, message)
	wantMessage(t, "change", sendJSON(t, app.e, http.MethodPatch, "/api/me", cookie,
		object{"email": "else@lilt.test", "displayName": "Grace"}), http.StatusTooManyRequests, message)
	if name := app.user(t, "ann@lilt.test").DisplayName; name != "Ann" {
		t.Errorf("name = %q, want the refused change to leave it", name)
	}
	app.patchMe(t, http.StatusOK, cookie, object{"displayName": "Grace"})
	app.want(t, http.StatusNoContent, http.MethodPost, "/api/me/verify", other, nil)
	app.link(t, "bob@lilt.test", "/verify")
	app.verify(t, http.StatusNoContent, pending)
}

func TestNameChangesDoNotUseUpMail(t *testing.T) {
	app := newAccountApp(t, true)
	cookie, _ := app.signup(t, "ann@lilt.test")
	for range 3 {
		app.patchMe(t, http.StatusOK, cookie, object{"displayName": "Grace", "email": "ann@lilt.test"})
	}
	key := strconv.FormatUint(uint64(app.user(t, "ann@lilt.test").ID), 10)
	for range 5 {
		if !app.api.allowMail(key) {
			t.Fatal("changing the name used up mail")
		}
	}
	if app.api.allowMail(key) {
		t.Error("a sixth mail was allowed")
	}
}

func TestFullOutbox(t *testing.T) {
	app := newAccountApp(t, true)
	cookie, _ := app.signup(t, "ann@lilt.test")
	app.api.Mail = mail.NewOutbox(app.api.Logger, nil)
	app.api.Mail.Close()
	app.want(t, http.StatusServiceUnavailable, http.MethodPost, "/api/me/verify", cookie, nil)
	app.want(t, http.StatusCreated, http.MethodPost, "/api/auth/signup", nil,
		object{"email": "bob@lilt.test", "password": testPassword, "displayName": "Bob"})
}

func TestNewEmailToken(t *testing.T) {
	for purpose, want := range map[model.EmailPurpose]time.Duration{
		model.PurposeReset: time.Hour, model.PurposeVerify: 24 * time.Hour,
	} {
		token, row := newEmailToken(1, purpose, "ann@lilt.test")
		if row.TokenHash != auth.HashToken(token) || row.TokenHash == token {
			t.Errorf("stored %q for %q, want its hash", row.TokenHash, token)
		}
		if ttl := time.Until(row.ExpiresAt); ttl > want || ttl < want-time.Minute {
			t.Errorf("%s link lasts %v, want %v", purpose, ttl, want)
		}
	}
}
