// Package handlers holds the HTTP handlers, the SPA handler and the central
// error handler.
package handlers

import (
	"log/slog"
	"net/http"

	"github.com/labstack/echo/v5"
	"github.com/labstack/echo/v5/middleware"

	"github.com/jwhumphries/app-base/auth"

	"github.com/jwhumphries/lilt/internal/mail"
	"github.com/jwhumphries/lilt/internal/repository"
)

// API holds what the JSON handlers share.
type API struct {
	Repo   *repository.Repo
	Logger *slog.Logger
	// SecureCookies limits cookies to HTTPS.
	SecureCookies bool
	Hasher        *auth.Hasher
	Passkeys      *auth.Passkeys
	// Mail is nil when mail is off.
	Mail *mail.Outbox
	// BaseURL starts every emailed link.
	BaseURL string
	// SignupsOpen lets the admin's switch decide about new accounts. Without
	// it there are none.
	SignupsOpen bool
	// AdminEmail is the address of the one admin; empty for none.
	AdminEmail string
	// Google and GitHub say which providers are configured.
	Google, GitHub bool

	mailLimit *middleware.RateLimiterMemoryStore
	visits    visitCounter
}

// Healthz reports liveness only; it does not touch the database.
func Healthz(c *echo.Context) error {
	return c.JSON(http.StatusOK, map[string]string{"status": "ok"})
}
