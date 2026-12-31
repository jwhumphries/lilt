package handlers

import (
	"io/fs"
	"net/http"
	"path"
	"strings"

	"github.com/labstack/echo/v5"
	"github.com/labstack/echo/v5/middleware"
)

// RegisterSPA serves the frontend build on the catch-all route. Paths that
// are not files get index.html, so client-side routes survive a reload.
func RegisterSPA(e *echo.Echo, fsys fs.FS) {
	fileServer := http.FileServerFS(fsys)
	e.Match([]string{http.MethodGet, http.MethodHead}, "/*", func(c *echo.Context) error {
		name := strings.TrimPrefix(c.Request().URL.Path, "/")
		if info, err := fs.Stat(fsys, name); name != "" && err == nil && !info.IsDir() {
			if strings.HasPrefix(name, "assets/") {
				c.Response().Header().Set("Cache-Control", "public, max-age=31536000, immutable")
			}
			fileServer.ServeHTTP(c.Response(), c.Request())
			return nil
		}
		index, err := fs.ReadFile(fsys, "index.html")
		if err != nil {
			return echo.ErrNotFound
		}
		c.Response().Header().Set("Cache-Control", "no-cache")
		return c.HTMLBlob(http.StatusOK, index)
	}, middleware.GzipWithConfig(middleware.GzipConfig{Skipper: isCompressed, MinLength: 1024}))
}

// isCompressed reports files that gzip cannot shrink: fonts and the dictionary.
func isCompressed(c *echo.Context) bool {
	switch path.Ext(c.Request().URL.Path) {
	case ".gz", ".woff2":
		return true
	}
	return false
}
