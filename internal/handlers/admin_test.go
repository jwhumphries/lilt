package handlers

import (
	"net/http"
	"strings"
	"testing"

	"github.com/jwhumphries/lilt/internal/model"
)

var adminRequests = []struct{ method, path string }{
	{http.MethodGet, "/api/admin/stats"},
	{http.MethodGet, "/api/admin/users"},
	{http.MethodPut, "/api/admin/signups"},
}

func TestOnlyTheAdminGetsIn(t *testing.T) {
	api, e, ann, admin := newUsageApp(t)
	refused := func(what string, cookie *http.Cookie) {
		t.Helper()
		for _, r := range adminRequests {
			wantMessage(t, what+" "+r.path, sendJSON(t, e, r.method, r.path, cookie, object{"open": false}), http.StatusNotFound, "Not Found")
		}
	}
	refused("signed out", nil)
	refused("someone else", ann)
	for _, r := range adminRequests {
		wantStatus(t, r.path, sendJSON(t, e, r.method, r.path, admin, object{"open": true}), http.StatusOK)
	}

	api.AdminEmail = "ann@lilt.test"
	refused("not confirmed", ann)
	refused("a former admin", admin)
	api.AdminEmail = ""
	refused("no admin set", admin)
}

func TestAdminNumbers(t *testing.T) {
	_, e, ann, admin := newUsageApp(t)
	doc := addDocument(t, e, ann, object{"title": "Secret song", "content": "hold the light", "scratchpad": "ideas"})
	tag := decode[model.Tag](t, sendJSON(t, e, http.MethodPost, "/api/tags", ann, object{"name": "Folk"}), http.StatusCreated)
	wantStatus(t, "patch", sendJSON(t, e, http.MethodPatch, documentPath(doc), ann,
		object{"description": "About Ben", "tagIds": []uint{tag.ID}}), http.StatusOK)
	addDocument(t, e, ann, object{"content": "two words"})
	sendJSON(t, e, http.MethodPost, "/api/visit", nil, object{"first": true})

	rec := send(t, e, http.MethodGet, "/api/admin/stats", admin)
	stats := decode[model.Stats](t, rec, http.StatusOK)
	today := stats.Days[len(stats.Days)-1]
	if len(stats.Days) != 1 || today.Visits != 1 || today.Visitors != 1 || today.Signups != 3 {
		t.Errorf("days = %+v, want only today with 1 visit and 3 sign-ups", stats.Days)
	}
	if stats.Users != (model.UserTotals{Total: 3, New: 3, Active: 1}) {
		t.Errorf("users = %+v, want 3, 3 new and 1 active", stats.Users)
	}
	if stats.Storage.Used < 4096 || stats.Storage.Limit != 700_000_000 || stats.Written != (model.Usage{Used: 32_000, Limit: 5_000_000_000}) {
		t.Errorf("storage = %+v, written = %+v", stats.Storage, stats.Written)
	}
	if stats.Signups != (model.SignupState{Open: true, Today: 3, Limit: 100}) {
		t.Errorf("signups = %+v", stats.Signups)
	}

	list := send(t, e, http.MethodGet, "/api/admin/users", admin)
	users := decode[[]model.UserUsage](t, list, http.StatusOK)
	first := users[0]
	if len(users) != 3 || first.Email != "ann@lilt.test" || first.EmailVerified || first.CreatedAt.IsZero() || first.LastActive == nil ||
		first.ActiveDays != 1 || first.Documents != 2 || first.Words != 5 || first.Bytes != 48 {
		t.Errorf("users = %+v, want ann first with 2 documents, 5 words and 48 bytes", users)
	}
	if last := users[2]; last.LastActive != nil || last.Documents != 0 || last.Bytes != 0 {
		t.Errorf("last = %+v, want someone who never wrote", last)
	}
	for _, text := range []string{"Secret", "hold", "ideas", "Ben", "Folk"} {
		if strings.Contains(rec.Body.String()+list.Body.String(), text) {
			t.Errorf("an admin answer contains %q from a document", text)
		}
	}
}

func TestSignupSwitch(t *testing.T) {
	api, e, _, admin := newUsageApp(t)
	turn := func(body any) model.SignupState {
		t.Helper()
		return decode[model.SignupState](t, sendJSON(t, e, http.MethodPut, "/api/admin/signups", admin, body), http.StatusOK)
	}
	for _, open := range []bool{false, true, false} {
		if got := turn(object{"open": open}); got.Open != open || got.Locked || got.Today != 3 {
			t.Errorf("turned to %v = %+v", open, got)
		}
		if allowed, err := api.signupsAllowed(t.Context()); err != nil || allowed != open {
			t.Errorf("allowed = %v, %v; want %v", allowed, err, open)
		}
	}
	wantStatus(t, "no value", sendJSON(t, e, http.MethodPut, "/api/admin/signups", admin, object{}), http.StatusUnprocessableEntity)

	turn(object{"open": true})
	api.SignupsOpen = false
	wantStatus(t, "locked", sendJSON(t, e, http.MethodPut, "/api/admin/signups", admin, object{"open": true}), http.StatusConflict)
	stats := decode[model.Stats](t, send(t, e, http.MethodGet, "/api/admin/stats", admin), http.StatusOK)
	if stats.Signups.Open || !stats.Signups.Locked {
		t.Errorf("signups = %+v, want closed and locked", stats.Signups)
	}
}

func TestUserSaysWhoIsAdmin(t *testing.T) {
	app := newAccountApp(t, false)
	app.api.AdminEmail = "ann@lilt.test"
	body := object{"email": "ann@lilt.test", "password": testPassword, "displayName": "Ann"}
	rec := app.want(t, http.StatusCreated, http.MethodPost, "/api/auth/signup", nil, body)
	if !strings.Contains(rec.Body.String(), `"admin":false`) {
		t.Errorf("sign-up = %s, want no admin before the email is confirmed", rec.Body)
	}
	user, err := app.api.Repo.UserByEmail(t.Context(), "ann@lilt.test")
	if err != nil {
		t.Fatal(err)
	}
	markConfirmed(t, app.api, user)
	rec = app.want(t, http.StatusOK, http.MethodPost, "/api/auth/login", nil, body)
	cookie := sessionSet(rec)
	for what, body := range map[string]string{
		"login": rec.Body.String(),
		"me":    app.want(t, http.StatusOK, http.MethodGet, "/api/me", cookie, nil).Body.String(),
		"patch": app.want(t, http.StatusOK, http.MethodPatch, "/api/me", cookie, object{"displayName": "A"}).Body.String(),
	} {
		if !strings.Contains(body, `"admin":true`) {
			t.Errorf("%s = %s, want admin", what, body)
		}
	}
	changed := app.want(t, http.StatusOK, http.MethodPatch, "/api/me", cookie, object{"email": "new@lilt.test"}).Body.String()
	if !strings.Contains(changed, `"admin":false`) {
		t.Errorf("another email = %s, want no admin", changed)
	}
}
