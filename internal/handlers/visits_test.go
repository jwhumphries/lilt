package handlers

import (
	"context"
	"net/http"
	"testing"

	"github.com/labstack/echo/v5"

	"github.com/jwhumphries/lilt/internal/model"
)

// newUsageApp has ann, bob and a confirmed admin.
func newUsageApp(t *testing.T) (api *API, e *echo.Echo, ann, admin *http.Cookie) {
	t.Helper()
	api, e, ann, _ = newDocumentsTest(t)
	api.AdminEmail, api.SignupsOpen = "Boss@Lilt.test", true
	api.RegisterUsage(e.Group("/api"))
	boss := newTestUser(t, api, "boss@lilt.test")
	markConfirmed(t, api, boss)
	return api, e, ann, signIn(t, api, boss.ID, sessionTTL)
}

func lastDay(t *testing.T, api *API) model.DayTotals {
	t.Helper()
	stats, err := api.Repo.Stats(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	return stats.Days[len(stats.Days)-1]
}

func TestVisits(t *testing.T) {
	api, e, ann, admin := newUsageApp(t)
	visit := func(cookie *http.Cookie, body any) {
		t.Helper()
		rec := sendJSON(t, e, http.MethodPost, "/api/visit", cookie, body)
		if rec.Code != http.StatusNoContent || rec.Body.Len() != 0 {
			t.Errorf("visit %v = %d %s, want an empty 204", body, rec.Code, rec.Body)
		}
	}
	visit(nil, object{"first": true})
	visit(ann, object{"first": true})
	visit(ann, object{"first": false})
	visit(admin, object{"first": true})
	visit(nil, "nonsense")

	if got := lastDay(t, api); got.Visits != 0 {
		t.Errorf("before a flush = %+v, want nothing written", got)
	}
	gone, cancel := context.WithCancel(t.Context())
	cancel()
	if err := api.FlushVisits(gone); err == nil {
		t.Error("a flush that cannot write succeeded")
	}
	for range 2 {
		if err := api.FlushVisits(t.Context()); err != nil {
			t.Fatal(err)
		}
		if got := lastDay(t, api); got.Visits != 3 || got.Visitors != 2 {
			t.Errorf("after a flush = %+v, want 3 visits by 2 visitors", got)
		}
	}

	users, err := api.Repo.UserUsage(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	for _, user := range users {
		if active := user.ActiveDays == 1 && user.LastActive != nil; active != (user.Email != "bob@lilt.test") {
			t.Errorf("%s = %+v, want only ann and the admin active", user.Email, user)
		}
	}
}

func TestVisitsAreRateLimitedInSilence(t *testing.T) {
	api, e, _, _ := newUsageApp(t)
	for range 20 {
		wantStatus(t, "visit", sendJSON(t, e, http.MethodPost, "/api/visit", nil, object{}), http.StatusNoContent)
	}
	if err := api.FlushVisits(t.Context()); err != nil {
		t.Fatal(err)
	}
	if got := lastDay(t, api); got.Visits < 5 || got.Visits > 7 {
		t.Errorf("counted %d of 20 quick visits, want about 5", got.Visits)
	}
}
