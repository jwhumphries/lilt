package handlers

import (
	"bytes"
	"fmt"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/jwhumphries/app-base/auth"

	"github.com/jwhumphries/lilt/internal/model"
	"github.com/jwhumphries/lilt/internal/repository"
)

const (
	testOrigin      = "https://lilt.test"
	passkeyRefused  = "that passkey did not work: try again, or sign in another way"
	passkeyNotAdded = "the passkey was not added: try again"
)

func (a accountApp) beginSignIn(t *testing.T) ceremonyStart {
	t.Helper()
	return decode[ceremonyStart](t, sendJSON(t, a.e, http.MethodPost, "/api/auth/passkey/begin", nil, nil), http.StatusOK)
}

func (a accountApp) finishSignIn(t *testing.T, token string, response any) *httptest.ResponseRecorder {
	t.Helper()
	return sendJSON(t, a.e, http.MethodPost, "/api/auth/passkey/finish?token="+token, nil, response)
}

func (a accountApp) beginAdd(t *testing.T, cookie *http.Cookie) ceremonyStart {
	t.Helper()
	return decode[ceremonyStart](t, sendJSON(t, a.e, http.MethodPost, "/api/me/passkeys/begin", cookie, nil), http.StatusOK)
}

func (a accountApp) finishAdd(t *testing.T, cookie *http.Cookie, token, name string, response any) *httptest.ResponseRecorder {
	t.Helper()
	query := url.Values{"token": {token}, "name": {name}}
	return sendJSON(t, a.e, http.MethodPost, "/api/me/passkeys/finish?"+query.Encode(), cookie, response)
}

func (a accountApp) addPasskey(t *testing.T, cookie *http.Cookie, name string) (model.Passkey, *authenticator) {
	t.Helper()
	key := newAuthenticator(t, a.api.BaseURL)
	start := a.beginAdd(t, cookie)
	passkey := decode[model.Passkey](t, a.finishAdd(t, cookie, start.Token, name, key.register(t, start.PublicKey)), http.StatusCreated)
	return passkey, key
}

func (a accountApp) stored(t *testing.T, key *authenticator) model.Passkey {
	t.Helper()
	passkey, err := a.api.Repo.PasskeyByCredentialID(t.Context(), key.id)
	if err != nil {
		t.Fatalf("get passkey: %v", err)
	}
	return passkey
}

func signCount(t *testing.T, passkey model.Passkey) uint32 {
	t.Helper()
	var credential struct {
		Authenticator struct{ SignCount uint32 }
	}
	unmarshal(t, passkey.Data, &credential)
	return credential.Authenticator.SignCount
}

func wantRefused(t *testing.T, what string, rec *httptest.ResponseRecorder) {
	t.Helper()
	wantMessage(t, what, rec, http.StatusUnauthorized, passkeyRefused)
	if sessionSet(rec) != nil {
		t.Errorf("%s started a session", what)
	}
}

func TestAddAPasskeyThenSignIn(t *testing.T) {
	for _, baseURL := range []string{testOrigin, "http://localhost:8080"} {
		app := newAccountApp(t, false)
		app.api.BaseURL = baseURL
		var err error
		if app.api.Passkeys, err = NewPasskeys(baseURL); err != nil {
			t.Fatalf("NewPasskeys(%s): %v", baseURL, err)
		}
		cookie, _ := app.signup(t, "ann@lilt.test")
		app.signup(t, "bob@lilt.test")
		passkey, key := app.addPasskey(t, cookie, "  Phone ")
		if passkey.ID == 0 || passkey.Name != "Phone" || passkey.LastUsedAt != nil {
			t.Errorf("added passkey = %+v, want an unused one called Phone", passkey)
		}

		for want := uint32(1); want <= 2; want++ {
			start := app.beginSignIn(t)
			rec := app.finishSignIn(t, start.Token, key.signIn(t, start.PublicKey))
			if rec.Code != http.StatusOK {
				t.Fatalf("sign-in %d at %s = %d %s, want 200", want, baseURL, rec.Code, rec.Body)
			}
			app.wantBody(t, strings.TrimSpace(rec.Body.String()), "/api/me", sessionSet(rec))
			if !strings.Contains(rec.Body.String(), "ann@lilt.test") {
				t.Errorf("signed in as %s, want ann", rec.Body)
			}
			if stored := app.stored(t, key); signCount(t, stored) != want || stored.LastUsedAt == nil {
				t.Errorf("stored sign count = %d, last used %v, want %d and a time", signCount(t, stored), stored.LastUsedAt, want)
			}
		}
	}
}

func TestPasskeyOptions(t *testing.T) {
	app := newAccountApp(t, false)
	cookie, _ := app.signup(t, "ann@lilt.test")
	_, key := app.addPasskey(t, cookie, "")

	var options struct {
		RP                 struct{ ID string }
		User               struct{ ID, Name, DisplayName string }
		ExcludeCredentials []struct{ ID string }
	}
	unmarshal(t, app.beginAdd(t, cookie).PublicKey, &options)
	if options.RP.ID != "lilt.test" || options.User.Name != "ann@lilt.test" || options.User.DisplayName != "Ann" ||
		options.User.ID != b64(app.user(t, "ann@lilt.test").WebAuthnID) {
		t.Errorf("options = %+v, want ann at lilt.test", options)
	}
	if len(options.ExcludeCredentials) != 1 || options.ExcludeCredentials[0].ID != b64(key.id) {
		t.Errorf("excluded = %v, want the passkey they have", options.ExcludeCredentials)
	}
}

func TestClonedPasskeyIsRefused(t *testing.T) {
	app := newAccountApp(t, false)
	logs := &bytes.Buffer{}
	app.api.Logger = slog.New(slog.NewJSONHandler(logs, nil))
	cookie, _ := app.signup(t, "ann@lilt.test")
	app.addPasskey(t, cookie, "Another")
	passkey, key := app.addPasskey(t, cookie, "Phone")
	clone := *key

	start := app.beginSignIn(t)
	if rec := app.finishSignIn(t, start.Token, key.signIn(t, start.PublicKey)); rec.Code != http.StatusOK {
		t.Fatalf("sign-in = %d %s, want 200", rec.Code, rec.Body)
	}
	before := app.stored(t, key)
	start = app.beginSignIn(t)
	wantRefused(t, "a clone", app.finishSignIn(t, start.Token, clone.signIn(t, start.PublicKey)))
	if after := app.stored(t, key); !bytes.Equal(after.Data, before.Data) || !after.LastUsedAt.Equal(*before.LastUsedAt) {
		t.Error("a clone changed the stored passkey")
	}
	if want := fmt.Sprintf(`"msg":"passkey may be cloned","passkeyId":%d`, passkey.ID); !strings.Contains(logs.String(), want) {
		t.Errorf("logs = %s, want %s", logs, want)
	}
}

func TestPasskeySignInRefusals(t *testing.T) {
	app := newAccountApp(t, false)
	cookie, _ := app.signup(t, "ann@lilt.test")
	_, key := app.addPasskey(t, cookie, "Phone")
	removed, removedKey := app.addPasskey(t, cookie, "Old phone")
	app.want(t, http.StatusNoContent, http.MethodDelete, fmt.Sprintf("/api/me/passkeys/%d", removed.ID), cookie, nil)

	phished := *key
	phished.origin = "https://lilt.test.evil.example"
	forger := *newAuthenticator(t, testOrigin)
	forger.id, forger.handle = key.id, key.handle
	stranger := *key
	stranger.handle = []byte("nobody")
	for name, device := range map[string]*authenticator{
		"another origin": &phished, "another key": &forger, "an unknown user": &stranger, "a removed passkey": removedKey,
	} {
		start := app.beginSignIn(t)
		wantRefused(t, name, app.finishSignIn(t, start.Token, device.signIn(t, start.PublicKey)))
		// The failure used the ceremony up.
		wantRefused(t, name+", then the right one", app.finishSignIn(t, start.Token, key.signIn(t, start.PublicKey)))
	}

	start := app.beginSignIn(t)
	wantRefused(t, "no response", app.finishSignIn(t, start.Token, nil))
	wantRefused(t, "no token", app.finishSignIn(t, "", nil))

	start = app.beginSignIn(t)
	if rec := app.finishSignIn(t, start.Token, key.signIn(t, start.PublicKey)); rec.Code != http.StatusOK {
		t.Fatalf("sign-in = %d %s, want 200", rec.Code, rec.Body)
	}
	wantRefused(t, "a used ceremony", app.finishSignIn(t, start.Token, key.signIn(t, start.PublicKey)))

	start = app.beginAdd(t, cookie)
	wantRefused(t, "a registration's ceremony", app.finishSignIn(t, start.Token, key.signIn(t, start.PublicKey)))

	ceremony, err := app.api.Passkeys.BeginLogin()
	if err != nil {
		t.Fatalf("BeginLogin: %v", err)
	}
	token := app.expiredCeremony(t, nil, ceremony)
	wantRefused(t, "an expired ceremony", app.finishSignIn(t, token, key.signIn(t, ceremony.PublicKey)))
}

func (a accountApp) expiredCeremony(t *testing.T, userID *uint, ceremony auth.PasskeyCeremony) string {
	t.Helper()
	token := auth.NewToken()
	_, err := a.api.Repo.CreateCeremony(t.Context(), model.Ceremony{
		TokenHash: auth.HashToken(token), UserID: userID, Data: ceremony.Session, ExpiresAt: time.Now().Add(-time.Second),
	})
	if err != nil {
		t.Fatalf("create ceremony: %v", err)
	}
	return token
}

func TestPasskeyRegistrationRefusals(t *testing.T) {
	app := newAccountApp(t, false)
	ann, _ := app.signup(t, "ann@lilt.test")
	bob, _ := app.signup(t, "bob@lilt.test")
	key := newAuthenticator(t, testOrigin)
	refused := func(what string, rec *httptest.ResponseRecorder) {
		t.Helper()
		wantMessage(t, what, rec, http.StatusBadRequest, passkeyNotAdded)
	}

	phished := newAuthenticator(t, "https://evil.example")
	start := app.beginAdd(t, ann)
	refused("another origin", app.finishAdd(t, ann, start.Token, "", phished.register(t, start.PublicKey)))
	refused("a failed ceremony again", app.finishAdd(t, ann, start.Token, "", key.register(t, start.PublicKey)))

	start = app.beginAdd(t, ann)
	refused("another user's ceremony", app.finishAdd(t, bob, start.Token, "", key.register(t, start.PublicKey)))

	start = app.beginSignIn(t)
	refused("a sign-in's ceremony", app.finishAdd(t, ann, start.Token, "", key.register(t, app.beginAdd(t, ann).PublicKey)))

	user := app.user(t, "ann@lilt.test")
	ceremony, err := app.api.Passkeys.BeginRegistration(passkeyUser(user, nil))
	if err != nil {
		t.Fatalf("BeginRegistration: %v", err)
	}
	token := app.expiredCeremony(t, &user.ID, ceremony)
	refused("an expired ceremony", app.finishAdd(t, ann, token, "", key.register(t, ceremony.PublicKey)))

	for _, cookie := range []*http.Cookie{ann, bob} {
		app.wantBody(t, `{"hasPassword":true,"identities":[],"passkeys":[]}`, "/api/me/logins", cookie)
	}

	start = app.beginAdd(t, ann)
	response := key.register(t, start.PublicKey)
	if rec := app.finishAdd(t, ann, start.Token, "", response); rec.Code != http.StatusCreated {
		t.Fatalf("add = %d %s, want 201", rec.Code, rec.Body)
	}
	refused("a used ceremony", app.finishAdd(t, ann, start.Token, "", response))
	for _, cookie := range []*http.Cookie{ann, bob} {
		start = app.beginAdd(t, cookie)
		wantMessage(t, "a known credential", app.finishAdd(t, cookie, start.Token, "", key.register(t, start.PublicKey)),
			http.StatusConflict, "that passkey has already been added")
	}
}

func TestPasskeyResponseSize(t *testing.T) {
	app := newAccountApp(t, false)
	cookie, _ := app.signup(t, "ann@lilt.test")
	big := object{"id": strings.Repeat("x", maxPasskeyResponseBytes)}
	for what, rec := range map[string]*httptest.ResponseRecorder{
		"sign-in":      app.finishSignIn(t, app.beginSignIn(t).Token, big),
		"registration": app.finishAdd(t, cookie, app.beginAdd(t, cookie).Token, "", big),
	} {
		wantMessage(t, what, rec, http.StatusRequestEntityTooLarge, "the passkey response is too large")
	}
}

func TestPasskeyNames(t *testing.T) {
	app := newAccountApp(t, false)
	ann, _ := app.signup(t, "ann@lilt.test")
	bob, _ := app.signup(t, "bob@lilt.test")
	passkey, _ := app.addPasskey(t, ann, "  ")
	if passkey.Name != "Passkey" {
		t.Errorf("unnamed passkey is called %q, want Passkey", passkey.Name)
	}
	long := strings.Repeat("é", maxPasskeyNameLength)
	app.addPasskey(t, ann, long)
	start := app.beginAdd(t, ann)
	rec := app.finishAdd(t, ann, start.Token, long+"é", newAuthenticator(t, testOrigin).register(t, start.PublicKey))
	wantMessage(t, "a long name", rec, http.StatusUnprocessableEntity, "name is over 100 characters")

	path := fmt.Sprintf("/api/me/passkeys/%d", passkey.ID)
	renamed := decode[model.Passkey](t, sendJSON(t, app.e, http.MethodPatch, path, ann, object{"name": " Laptop "}), http.StatusOK)
	if renamed.ID != passkey.ID || renamed.Name != "Laptop" {
		t.Errorf("renamed = %+v, want Laptop", renamed)
	}
	app.want(t, http.StatusUnprocessableEntity, http.MethodPatch, path, ann, object{"name": " "})
	app.want(t, http.StatusUnprocessableEntity, http.MethodPatch, path, ann, object{"name": long + "é"})
	app.want(t, http.StatusNotFound, http.MethodPatch, path, bob, object{"name": "Mine"})
	app.want(t, http.StatusNotFound, http.MethodPatch, "/api/me/passkeys/x", ann, object{"name": "Mine"})
}

func TestRemovePasskeys(t *testing.T) {
	app := newAccountApp(t, false)
	ann, _ := app.signup(t, "ann@lilt.test")
	bob, _ := app.signup(t, "bob@lilt.test")
	first, _ := app.addPasskey(t, ann, "First")
	second, _ := app.addPasskey(t, ann, "Second")
	path := func(p model.Passkey) string { return fmt.Sprintf("/api/me/passkeys/%d", p.ID) }

	app.want(t, http.StatusNoContent, http.MethodDelete, "/api/me/password", ann, nil)
	app.want(t, http.StatusNotFound, http.MethodDelete, path(first), bob, nil)
	app.want(t, http.StatusNoContent, http.MethodDelete, path(first), ann, nil)
	app.want(t, http.StatusNotFound, http.MethodDelete, path(first), ann, nil)
	wantMessage(t, "the last way in", sendJSON(t, app.e, http.MethodDelete, path(second), ann, nil),
		http.StatusConflict, "this is your only way to sign in")
}

func TestPasskeyLimit(t *testing.T) {
	app := newAccountApp(t, false)
	ann, _ := app.signup(t, "ann@lilt.test")
	for i := range repository.MaxPasskeys - 1 {
		_, err := app.api.Repo.AddPasskey(t.Context(), model.Passkey{UserID: 1, CredentialID: []byte{byte(i)}, Name: "Key", Data: []byte("{}")})
		if err != nil {
			t.Fatal(err)
		}
	}
	late := app.beginAdd(t, ann)
	app.addPasskey(t, ann, "")
	const full = "you already have 20 passkeys: remove one first"
	wantMessage(t, "begin", sendJSON(t, app.e, http.MethodPost, "/api/me/passkeys/begin", ann, nil), http.StatusConflict, full)
	response := newAuthenticator(t, testOrigin).register(t, late.PublicKey)
	wantMessage(t, "finish", app.finishAdd(t, ann, late.Token, "", response), http.StatusConflict, full)
}
