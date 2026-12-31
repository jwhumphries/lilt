package handlers

import (
	"fmt"
	"net/http"
	"strings"
	"testing"

	"github.com/jwhumphries/lilt/internal/model"
)

func (a accountApp) patchMe(t *testing.T, status int, cookie *http.Cookie, body object) string {
	t.Helper()
	return strings.TrimSpace(a.want(t, status, http.MethodPatch, "/api/me", cookie, body).Body.String())
}

func TestUpdateName(t *testing.T) {
	app := newAccountApp(t, true)
	cookie, _ := app.signup(t, "ann@lilt.test")
	want := `{"id":1,"email":"ann@lilt.test","emailVerified":false,"displayName":"Grace","admin":false}`
	if got := app.patchMe(t, http.StatusOK, cookie, object{"displayName": " Grace "}); got != want {
		t.Errorf("PATCH = %s, want %s", got, want)
	}
	app.patchMe(t, http.StatusUnprocessableEntity, cookie, object{"displayName": " "})
	app.patchMe(t, http.StatusUnprocessableEntity, cookie, object{"email": "Ann <ann@lilt.test>"})
}

func TestEmailChangeWaitsForItsLink(t *testing.T) {
	app := newAccountApp(t, true)
	cookie, token := app.signup(t, "old@lilt.test")
	app.verify(t, http.StatusNoContent, token)

	kept := `{"id":1,"email":"old@lilt.test","emailVerified":true,"displayName":"Ann","admin":false}`
	if got := app.patchMe(t, http.StatusOK, cookie, object{"email": "typo@lilt.test"}); got != kept {
		t.Errorf("PATCH = %s, want %s", got, kept)
	}
	stale := app.link(t, "typo@lilt.test", "/verify")
	app.patchMe(t, http.StatusOK, cookie, object{"email": "New@lilt.test"})
	token = app.link(t, "new@lilt.test", "/verify")

	app.verify(t, http.StatusBadRequest, stale)
	app.login(t, http.StatusOK, "old@lilt.test", testPassword)
	app.verify(t, http.StatusNoContent, token)
	app.login(t, http.StatusUnauthorized, "old@lilt.test", testPassword)
	changed := `{"id":1,"email":"new@lilt.test","emailVerified":true,"displayName":"Ann","admin":false}`
	app.wantBody(t, changed, "/api/me", cookie)

	user := app.user(t, "new@lilt.test")
	app.verify(t, http.StatusBadRequest, app.expiredToken(t, user.ID, model.PurposeVerify, "late@lilt.test"))
	app.wantBody(t, changed, "/api/me", cookie)
}

func TestEmailChangeToATakenAddress(t *testing.T) {
	app := newAccountApp(t, true)
	cookie, _ := app.signup(t, "ann@lilt.test")
	app.signup(t, "bob@lilt.test")
	unchanged := `{"id":1,"email":"ann@lilt.test","emailVerified":false,"displayName":"Ann","admin":false}`
	app.patchMe(t, http.StatusConflict, cookie, object{"email": "bob@lilt.test", "displayName": "Grace"})
	app.wantBody(t, unchanged, "/api/me", cookie)

	app.patchMe(t, http.StatusOK, cookie, object{"email": "free@lilt.test"})
	token := app.link(t, "free@lilt.test", "/verify")
	app.signup(t, "free@lilt.test")
	app.verify(t, http.StatusConflict, token)
	app.wantBody(t, unchanged, "/api/me", cookie)
}

func TestEmailChangeWithoutMail(t *testing.T) {
	app := newAccountApp(t, false)
	cookie, _ := app.signup(t, "old@lilt.test")
	app.signup(t, "bob@lilt.test")
	want := `{"id":1,"email":"new@lilt.test","emailVerified":false,"displayName":"Ann","admin":false}`
	if got := app.patchMe(t, http.StatusOK, cookie, object{"email": "new@lilt.test"}); got != want {
		t.Errorf("PATCH = %s, want %s", got, want)
	}
	app.patchMe(t, http.StatusConflict, cookie, object{"email": "bob@lilt.test"})
}

func TestChangePassword(t *testing.T) {
	app := newAccountApp(t, false)
	other, _ := app.signup(t, "ann@lilt.test")
	cookie := app.login(t, http.StatusOK, "ann@lilt.test", testPassword)
	put := func(status int, body object) {
		t.Helper()
		app.want(t, status, http.MethodPut, "/api/me/password", cookie, body)
	}

	put(http.StatusUnprocessableEntity, object{"current": testPassword, "password": "short"})
	put(http.StatusForbidden, object{"password": "a new password"})
	put(http.StatusForbidden, object{"current": "wrong", "password": "a new password"})
	app.want(t, http.StatusOK, http.MethodGet, "/api/me", other, nil)
	put(http.StatusNoContent, object{"current": testPassword, "password": "a new password"})

	app.want(t, http.StatusOK, http.MethodGet, "/api/me", cookie, nil)
	app.want(t, http.StatusUnauthorized, http.MethodGet, "/api/me", other, nil)
	app.login(t, http.StatusUnauthorized, "ann@lilt.test", testPassword)
	app.login(t, http.StatusOK, "ann@lilt.test", "a new password")
}

func TestLoginsAndTheLastWayIn(t *testing.T) {
	app := newAccountApp(t, false)
	cookie, _ := app.signup(t, "ann@lilt.test")
	stranger, _ := app.signup(t, "bob@lilt.test")
	app.wantBody(t, `{"hasPassword":true,"identities":[],"passkeys":[]}`, "/api/me/logins", cookie)
	app.want(t, http.StatusConflict, http.MethodDelete, "/api/me/password", cookie, nil)

	identity := app.linkIdentity(t, app.user(t, "ann@lilt.test").ID)
	path := fmt.Sprintf("/api/me/identities/%d", identity.ID)
	app.want(t, http.StatusNoContent, http.MethodDelete, "/api/me/password", cookie, nil)
	logins := decode[struct {
		HasPassword bool
		Identities  []model.Identity
	}](t, send(t, app.e, http.MethodGet, "/api/me/logins", cookie), http.StatusOK)
	if logins.HasPassword || len(logins.Identities) != 1 || logins.Identities[0].ID != identity.ID {
		t.Errorf("logins = %+v, want only the identity", logins)
	}
	app.want(t, http.StatusConflict, http.MethodDelete, path, cookie, nil)

	// With no password set, none has to be given.
	app.want(t, http.StatusNoContent, http.MethodPut, "/api/me/password", cookie, object{"password": testPassword})
	app.want(t, http.StatusNotFound, http.MethodDelete, path, stranger, nil)
	app.want(t, http.StatusNotFound, http.MethodDelete, "/api/me/identities/x", cookie, nil)
	app.want(t, http.StatusNoContent, http.MethodDelete, path, cookie, nil)
}

func TestDeleteAccount(t *testing.T) {
	app := newAccountApp(t, false)
	cookie, _ := app.signup(t, "ann@lilt.test")
	for _, confirm := range []string{"", "bob@lilt.test"} {
		app.want(t, http.StatusUnprocessableEntity, http.MethodDelete, "/api/me", cookie, object{"confirm": confirm})
	}
	rec := app.want(t, http.StatusNoContent, http.MethodDelete, "/api/me", cookie, object{"confirm": " Ann@Lilt.test"})
	if set := sessionSet(rec); set == nil || set.MaxAge >= 0 {
		t.Errorf("cookie = %+v, want it cleared", set)
	}
	app.want(t, http.StatusUnauthorized, http.MethodGet, "/api/me", cookie, nil)
	app.login(t, http.StatusUnauthorized, "ann@lilt.test", testPassword)
	app.signup(t, "ann@lilt.test")
}
