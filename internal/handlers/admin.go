package handlers

import (
	"context"
	"errors"
	"net/http"

	"github.com/labstack/echo/v5"

	"github.com/jwhumphries/lilt/internal/model"
	"github.com/jwhumphries/lilt/internal/repository"
)

// RegisterUsage adds the visit and admin routes to the /api group.
func (a *API) RegisterUsage(g *echo.Group) {
	// Its own limit, so that visits use up nobody's tries to sign in.
	g.POST("/visit", a.visit, rateLimit(1, 5, visitor, func(c *echo.Context) error {
		return c.NoContent(http.StatusNoContent)
	}))

	admin := g.Group("/admin", a.RequireAdmin)
	admin.GET("/stats", a.adminStats)
	admin.GET("/users", a.adminUsers)
	admin.PUT("/signups", a.setSignups)
}

// isAdmin asks for a confirmed email even when mail is off. Otherwise whoever
// signs up with the admin's address first would be the admin.
func (a *API) isAdmin(user model.User) bool {
	return a.AdminEmail != "" && user.EmailVerifiedAt != nil && user.Email == repository.NormalizeEmail(a.AdminEmail)
}

// RequireAdmin answers everyone else as if the route did not exist.
func (a *API) RequireAdmin(next echo.HandlerFunc) echo.HandlerFunc {
	return func(c *echo.Context) error {
		session, err := a.session(c)
		if errors.Is(err, repository.ErrNotFound) {
			return echo.ErrNotFound
		}
		if err != nil {
			return err
		}
		if !a.isAdmin(*session.User) {
			return echo.ErrNotFound
		}
		return next(c)
	}
}

func (a *API) adminStats(c *echo.Context) error {
	ctx := c.Request().Context()
	if err := a.FlushVisits(ctx); err != nil {
		return err
	}
	stats, err := a.Repo.Stats(ctx)
	if err != nil {
		return err
	}
	stats.Signups = a.lock(stats.Signups)
	return c.JSON(http.StatusOK, stats)
}

func (a *API) adminUsers(c *echo.Context) error {
	users, err := a.Repo.UserUsage(c.Request().Context())
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, users)
}

func (a *API) setSignups(c *echo.Context) error {
	var body struct {
		Open *bool `json:"open"`
	}
	if err := echo.BindBody(c, &body); err != nil {
		return err
	}
	if body.Open == nil {
		return unprocessable("open is needed")
	}
	if !a.SignupsOpen {
		return echo.NewHTTPError(http.StatusConflict, "sign-ups are closed in the server's settings")
	}
	ctx := c.Request().Context()
	if err := a.Repo.SetSignupsOpen(ctx, *body.Open); err != nil {
		return err
	}
	stats, err := a.Repo.Stats(ctx)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, a.lock(stats.Signups))
}

func (a *API) lock(state model.SignupState) model.SignupState {
	state.Locked = !a.SignupsOpen
	state.Open = state.Open && a.SignupsOpen
	return state
}

// signupsAllowed reports whether someone could make an account now.
func (a *API) signupsAllowed(ctx context.Context) (bool, error) {
	if !a.SignupsOpen {
		return false, nil
	}
	return a.Repo.SignupsAllowed(ctx)
}

// sendUser writes a user in the shape the browser expects.
func (a *API) sendUser(c *echo.Context, code int, user model.User) error {
	return c.JSON(code, struct {
		ID            uint   `json:"id"`
		Email         string `json:"email"`
		EmailVerified bool   `json:"emailVerified"`
		DisplayName   string `json:"displayName"`
		Admin         bool   `json:"admin"`
	}{user.ID, user.Email, user.EmailVerifiedAt != nil, user.DisplayName, a.isAdmin(user)})
}
