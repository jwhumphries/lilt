package handlers

import (
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"testing"

	"github.com/jwhumphries/lilt/internal/model"
	"github.com/jwhumphries/lilt/internal/repository"
)

func TestLimitAnswers(t *testing.T) {
	tests := []struct {
		err     repository.LimitError
		status  int
		message string
	}{
		{repository.LimitError{Reason: repository.LimitDocuments, Max: 1000}, 422, "you have reached 1,000 documents: delete some to add more"},
		{repository.LimitError{Reason: repository.LimitDocuments, Max: 20, Unconfirmed: true}, 422, "you have reached 20 documents: delete some, or confirm your email for more room"},
		{repository.LimitError{Reason: repository.LimitStored, Max: 10_000_000}, 422, "you have reached 10 MB of text: delete some to add more"},
		{repository.LimitError{Reason: repository.LimitTags, Max: 200}, 422, "you have reached 200 tags: delete some to add more"},
		{repository.LimitError{Reason: repository.LimitDay, Max: 1}, 429, "you have saved a lot today: saving goes on tomorrow"},
		{repository.LimitError{Reason: repository.LimitSiteDay, Max: 1}, 503, "Lilt cannot save more today"},
		{repository.LimitError{Reason: repository.LimitSiteFull, Max: 1}, 503, "Lilt is out of room for now"},
	}
	for _, tt := range tests {
		code, message := status(fmt.Errorf("save: %w", &tt.err))
		if code != tt.status || message != tt.message {
			t.Errorf("%s = %d %q, want %d %q", tt.err.Reason, code, message, tt.status, tt.message)
		}
	}
}

func TestDocumentLimitReached(t *testing.T) {
	api, e, ann, _ := newDocumentsTest(t)
	api.Repo.Limits.Unconfirmed.Documents = 1
	doc := addDocument(t, e, ann, object{"content": "one"})

	wantMessage(t, "create", sendJSON(t, e, http.MethodPost, "/api/documents", ann, object{}), http.StatusUnprocessableEntity,
		"you have reached 1 documents: delete some, or confirm your email for more room")
	wantStatus(t, "duplicate", send(t, e, http.MethodPost, documentPath(doc)+"/duplicate", ann), http.StatusUnprocessableEntity)
	wantStatus(t, "delete", send(t, e, http.MethodDelete, documentPath(doc), ann), http.StatusNoContent)
	addDocument(t, e, ann, object{})
}

func TestChangesAreRateLimited(t *testing.T) {
	_, e, ann, bob := newDocumentsTest(t)
	doc := addDocument(t, e, ann, object{})
	refused := 0
	for i := range 40 {
		rec := sendJSON(t, e, http.MethodPost, "/api/tags", ann, object{"name": strconv.Itoa(i)})
		if rec.Code == http.StatusTooManyRequests {
			refused++
		}
	}
	if refused < 5 || refused > 11 {
		t.Errorf("refused = %d of 41 quick changes, want about 11", refused)
	}
	body := object{"title": "", "content": "", "scratchpad": "", "revision": 1}
	wantMessage(t, "save", sendJSON(t, e, http.MethodPut, documentPath(doc)+"/content", ann, body), http.StatusTooManyRequests, tryLater)
	wantStatus(t, "delete", send(t, e, http.MethodDelete, documentPath(doc), ann), http.StatusTooManyRequests)
	wantStatus(t, "read", send(t, e, http.MethodGet, documentPath(doc), ann), http.StatusOK)
	addDocument(t, e, bob, object{})
}

func TestClosedSignups(t *testing.T) {
	app := newAccountApp(t, false)
	body := object{"email": "ann@lilt.test", "password": testPassword, "displayName": "Ann"}
	check := func(what string, open bool) {
		t.Helper()
		features := send(t, app.e, http.MethodGet, "/api/features", nil).Body.String()
		if strings.Contains(features, `"signups":true`) != open {
			t.Errorf("%s: features = %s, want signups %v", what, features, open)
		}
		if !open {
			wantMessage(t, what, sendJSON(t, app.e, http.MethodPost, "/api/auth/signup", nil, body),
				http.StatusForbidden, "new accounts are closed for now")
		}
	}
	check("open", true)
	if err := app.api.Repo.SetSignupsOpen(t.Context(), false); err != nil {
		t.Fatal(err)
	}
	check("switch off", false)
	if err := app.api.Repo.SetSignupsOpen(t.Context(), true); err != nil {
		t.Fatal(err)
	}
	app.api.SignupsOpen = false
	check("locked", false)
	app.api.SignupsOpen = true
	app.api.Repo.Limits.DaySignups = 0
	check("enough for today", false)
}

func markConfirmed(t *testing.T, api *API, user model.User) {
	t.Helper()
	_, row := newEmailToken(user.ID, model.PurposeVerify, user.Email)
	if _, err := api.Repo.CreateEmailToken(t.Context(), row); err != nil {
		t.Fatal(err)
	}
	if err := api.Repo.VerifyEmail(t.Context(), row.TokenHash); err != nil {
		t.Fatal(err)
	}
}

func TestAccountChangesAreRateLimited(t *testing.T) {
	for _, r := range []struct{ method, path string }{
		{http.MethodPost, "/api/me/passkeys/begin"},
		{http.MethodPatch, "/api/me/passkeys/1"},
		{http.MethodDelete, "/api/me/passkeys/1"},
		{http.MethodDelete, "/api/me/password"},
	} {
		app := newAccountApp(t, false)
		cookie := signIn(t, app.api, newTestUser(t, app.api, "ann@lilt.test").ID, sessionTTL)
		var last int
		for range 35 {
			last = sendJSON(t, app.e, r.method, r.path, cookie, object{"name": "x"}).Code
		}
		if last != http.StatusTooManyRequests {
			t.Errorf("35th quick %s %s = %d, want 429", r.method, r.path, last)
		}
	}
}
