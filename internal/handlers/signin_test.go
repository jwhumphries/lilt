package handlers

import (
	"maps"
	"net/http"
	"strings"
	"testing"
	"time"
)

func TestSignup(t *testing.T) {
	app := newAccountApp(t, true)
	rec := app.want(t, http.StatusCreated, http.MethodPost, "/api/auth/signup", nil,
		object{"email": " Ann@Lilt.test ", "password": "pässword", "displayName": " Ann "})
	want := `{"id":1,"email":"ann@lilt.test","emailVerified":false,"displayName":"Ann","admin":false}`
	if got := strings.TrimSpace(rec.Body.String()); got != want {
		t.Errorf("signup = %s, want %s", got, want)
	}
	cookie := sessionSet(rec)
	app.wantBody(t, want, "/api/me", cookie)

	token := app.link(t, "ann@lilt.test", "/verify")
	app.verify(t, http.StatusNoContent, token)
	app.verify(t, http.StatusBadRequest, token)
	app.wantBody(t, strings.Replace(want, "false", "true", 1), "/api/me", cookie)

	app.want(t, http.StatusConflict, http.MethodPost, "/api/auth/signup", nil,
		object{"email": "ANN@lilt.test", "password": testPassword, "displayName": "Eve"})
}

func TestMailOff(t *testing.T) {
	app := newAccountApp(t, false)
	cookie, _ := app.signup(t, "ann@lilt.test")
	app.want(t, http.StatusOK, http.MethodGet, "/api/me", cookie, nil)
	app.want(t, http.StatusNotFound, http.MethodPost, "/api/auth/reset", nil, object{"email": "ann@lilt.test"})
	app.want(t, http.StatusNotFound, http.MethodPost, "/api/me/verify", cookie, nil)
}

func TestClosedSignupsStillAllowSignIn(t *testing.T) {
	app := newAccountApp(t, true)
	app.signup(t, "ann@lilt.test")
	app.api.SignupsOpen = false

	rec := sendJSON(t, app.e, http.MethodPost, "/api/auth/signup", nil,
		object{"email": "bob@lilt.test", "password": testPassword, "displayName": "Bob"})
	wantMessage(t, "signup", rec, http.StatusForbidden, "new accounts are closed for now")
	app.login(t, http.StatusUnauthorized, "bob@lilt.test", testPassword)
	app.login(t, http.StatusOK, "ann@lilt.test", testPassword)
}

func TestSignupValidation(t *testing.T) {
	app := newAccountApp(t, true)
	longest := object{
		"email":       strings.Repeat("a", 249) + "@b.cd",
		"password":    strings.Repeat("é", 200),
		"displayName": strings.Repeat("é", 100),
	}
	for field, values := range map[string][]string{
		"email": {
			"", "ann", "ann@", "Ann <ann@lilt.test>", "<ann@lilt.test>", "ann@lilt.test, bob@lilt.test",
			"ann@lilt.test\r\nBcc: bob@lilt.test", strings.Repeat("a", 250) + "@b.cd",
		},
		"password":    {"", "ééééééé", strings.Repeat("é", 201)},
		"displayName": {"", " \t", strings.Repeat("é", 101)},
	} {
		for _, value := range values {
			body := maps.Clone(longest)
			body[field] = value
			app.want(t, http.StatusUnprocessableEntity, http.MethodPost, "/api/auth/signup", nil, body)
		}
	}
	app.want(t, http.StatusCreated, http.MethodPost, "/api/auth/signup", nil, longest)
	app.link(t, strings.Repeat("a", 249)+"@b.cd", "/verify")
}

func TestLoginAndLogout(t *testing.T) {
	app := newAccountApp(t, false)
	app.signup(t, "ann@lilt.test")
	cookie := app.login(t, http.StatusOK, " ANN@lilt.test", testPassword)
	app.want(t, http.StatusOK, http.MethodGet, "/api/me", cookie, nil)
	app.want(t, http.StatusNoContent, http.MethodPost, "/api/auth/logout", cookie, nil)
	app.want(t, http.StatusUnauthorized, http.MethodGet, "/api/me", cookie, nil)
}

func TestLoginDoesNotRevealAccounts(t *testing.T) {
	app := newAccountApp(t, false)
	app.signup(t, "ann@lilt.test")
	user := newTestUser(t, app.api, "nopassword@lilt.test")
	app.linkIdentity(t, user.ID)
	if err := app.api.Repo.RemovePassword(t.Context(), user.ID); err != nil {
		t.Fatalf("remove password: %v", err)
	}

	// The fastest of a few tries is the least noisy.
	try := func(email, password string) time.Duration {
		fastest := time.Hour
		for range 3 {
			start := time.Now()
			rec := sendJSON(t, app.e, http.MethodPost, "/api/auth/login", nil, object{"email": email, "password": password})
			fastest = min(fastest, time.Since(start))
			wantMessage(t, email, rec, http.StatusUnauthorized, "wrong email or password")
		}
		return fastest
	}
	known := try("ann@lilt.test", "wrong password")
	for _, email := range []string{"nobody@lilt.test", "nopassword@lilt.test"} {
		if took := try(email, testPassword); took < known/4 {
			t.Errorf("%s took %v, want about %v", email, took, known)
		}
	}
	try("ann@lilt.test", strings.Repeat("x", 201))
}
