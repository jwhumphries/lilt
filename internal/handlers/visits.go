package handlers

import (
	"context"
	"errors"
	"net/http"
	"sync"

	"github.com/labstack/echo/v5"

	"github.com/jwhumphries/lilt/internal/repository"
)

// visitCounter holds visits until they are written together, so that a flood
// of them does not become a flood of writes.
type visitCounter struct {
	mu   sync.Mutex
	days map[string]dayVisits
}

type dayVisits struct {
	visits, visitors int64
}

func (v *visitCounter) add(day string, more dayVisits) {
	v.mu.Lock()
	defer v.mu.Unlock()
	if v.days == nil {
		v.days = map[string]dayVisits{}
	}
	sum := v.days[day]
	sum.visits += more.visits
	sum.visitors += more.visitors
	v.days[day] = sum
}

func (v *visitCounter) take() map[string]dayVisits {
	v.mu.Lock()
	defer v.mu.Unlock()
	days := v.days
	v.days = nil
	return days
}

// visit counts someone opening Lilt. The browser says whether that is its
// first time today, so nothing about it is stored. It must never bother the
// writer: the answer is always the same.
func (a *API) visit(c *echo.Context) error {
	var body struct {
		First bool `json:"first"`
	}
	if err := echo.BindBody(c, &body); err != nil {
		return c.NoContent(http.StatusNoContent)
	}
	session, err := a.session(c)
	if err == nil {
		err = a.Repo.MarkActive(c.Request().Context(), session.UserID)
	}
	if err != nil && !errors.Is(err, repository.ErrNotFound) {
		a.Logger.Warn("noting an active user", "error", err)
	}
	if session.User == nil || !a.isAdmin(*session.User) {
		visit := dayVisits{visits: 1}
		if body.First {
			visit.visitors = 1
		}
		a.visits.add(repository.Today(), visit)
	}
	return c.NoContent(http.StatusNoContent)
}

// FlushVisits writes the visits counted since the last time. What fails is
// kept for the next.
func (a *API) FlushVisits(ctx context.Context) error {
	var failed error
	for day, counted := range a.visits.take() {
		if err := a.Repo.AddVisits(ctx, day, counted.visits, counted.visitors); err != nil {
			a.visits.add(day, counted)
			failed = err
		}
	}
	return failed
}
