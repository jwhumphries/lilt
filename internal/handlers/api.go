// Package handlers holds the HTTP handlers, the SPA handler and the central
// error handler.
package handlers

import (
	"net/http"

	"github.com/labstack/echo/v5"
)

// Healthz reports liveness only; it does not touch the database.
func Healthz(c *echo.Context) error {
	return c.JSON(http.StatusOK, map[string]string{"status": "ok"})
}
