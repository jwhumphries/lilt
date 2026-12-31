package handlers

import (
	"errors"
	"fmt"
	"net/http"
	"time"

	"github.com/labstack/echo/v5"

	"github.com/jwhumphries/app-base/auth"

	"github.com/jwhumphries/lilt/internal/model"
	"github.com/jwhumphries/lilt/internal/repository"
)

const (
	sessionCookie  = "lilt_session"
	sessionTTL     = 30 * 24 * time.Hour
	sessionRenewal = time.Hour
	sessionKey     = "session"
)

// startSession signs a user in on this browser.
func (a *API) startSession(c *echo.Context, userID uint) error {
	token := auth.NewToken()
	expiresAt := time.Now().Add(sessionTTL)
	_, err := a.Repo.CreateSession(c.Request().Context(), model.Session{
		TokenHash: auth.HashToken(token),
		UserID:    userID,
		ExpiresAt: expiresAt,
	})
	if err != nil {
		return fmt.Errorf("start session: %w", err)
	}
	a.setSessionCookie(c, token, sessionTTL)
	return nil
}

// endSession signs this browser out.
func (a *API) endSession(c *echo.Context) error {
	session, err := a.session(c)
	if errors.Is(err, repository.ErrNotFound) {
		a.clearSessionCookie(c)
		return nil
	}
	if err != nil {
		return err
	}
	a.clearSessionCookie(c)
	return a.Repo.DeleteSession(c.Request().Context(), session.ID)
}

// session returns the request's session with its user, or
// repository.ErrNotFound when nobody is signed in.
func (a *API) session(c *echo.Context) (model.Session, error) {
	cookie, err := c.Cookie(sessionCookie)
	if err != nil || cookie.Value == "" {
		return model.Session{}, repository.ErrNotFound
	}
	return a.Repo.SessionByTokenHash(c.Request().Context(), auth.HashToken(cookie.Value))
}

// RequireUser answers 401 without a session, and otherwise makes
// currentSession and currentUser available.
func (a *API) RequireUser(next echo.HandlerFunc) echo.HandlerFunc {
	return func(c *echo.Context) error {
		session, err := a.session(c)
		if errors.Is(err, repository.ErrNotFound) {
			return echo.NewHTTPError(http.StatusUnauthorized, "sign in first")
		}
		if err != nil {
			return err
		}
		if err := a.renewSession(c, session); err != nil {
			return err
		}
		c.Set(sessionKey, session)
		return next(c)
	}
}

func (a *API) renewSession(c *echo.Context, session model.Session) error {
	expiresAt := time.Now().Add(sessionTTL)
	if expiresAt.Sub(session.ExpiresAt) < sessionRenewal {
		return nil
	}
	err := a.Repo.ExtendSession(c.Request().Context(), session.ID, expiresAt)
	if errors.Is(err, repository.ErrNotFound) {
		// Signed out elsewhere since it was read.
		return echo.NewHTTPError(http.StatusUnauthorized, "sign in first")
	}
	if err != nil {
		return err
	}
	cookie, err := c.Cookie(sessionCookie)
	if err != nil {
		return err
	}
	a.setSessionCookie(c, cookie.Value, sessionTTL)
	return nil
}

// currentSession is the session RequireUser found.
func currentSession(c *echo.Context) model.Session {
	session, ok := c.Get(sessionKey).(model.Session)
	if !ok || session.User == nil {
		panic("handlers: route is missing RequireUser")
	}
	return session
}

// currentUser is the user RequireUser found.
func currentUser(c *echo.Context) model.User {
	return *currentSession(c).User
}

func (a *API) setSessionCookie(c *echo.Context, token string, ttl time.Duration) {
	c.SetCookie(&http.Cookie{ //nolint:gosec // Secure is off only in development, which has no HTTPS
		Name:     sessionCookie,
		Value:    token,
		Path:     "/",
		MaxAge:   int(ttl.Seconds()),
		HttpOnly: true,
		Secure:   a.SecureCookies,
		SameSite: http.SameSiteLaxMode,
	})
}

func (a *API) clearSessionCookie(c *echo.Context) {
	a.setSessionCookie(c, "", -time.Second)
}
