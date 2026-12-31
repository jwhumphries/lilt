package main

import (
	"context"
	"fmt"
	"io/fs"
	"log/slog"
	"net/http"
	"net/netip"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/labstack/echo/v5"
	"github.com/labstack/echo/v5/middleware"

	"github.com/jwhumphries/app-base/auth"

	"github.com/jwhumphries/lilt/internal/config"
	"github.com/jwhumphries/lilt/internal/handlers"
	"github.com/jwhumphries/lilt/internal/mail"
	"github.com/jwhumphries/lilt/internal/repository"
	"github.com/jwhumphries/lilt/internal/static"
	"github.com/jwhumphries/lilt/version"
)

const (
	maxBodyBytes  = 1024 * 1024
	purgeInterval = 24 * time.Hour
	visitInterval = time.Minute
)

func runServer(ctx context.Context, cfg config.Config) error {
	ctx, stop := signal.NotifyContext(ctx, os.Interrupt, syscall.SIGTERM)
	defer stop()

	logger := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: cfg.Level()}))

	repo, err := repository.Open(cfg.DBPath)
	if err != nil {
		return err
	}
	defer func() {
		if err := repo.Close(); err != nil {
			logger.Error("closing database", "error", err)
		}
	}()

	dist, err := static.Dist()
	if err != nil {
		return fmt.Errorf("open embedded frontend: %w", err)
	}
	go purgeExpired(ctx, repo, logger)

	var outbox *mail.Outbox
	if cfg.SMTPHost != "" {
		outbox = mail.NewOutbox(logger, mail.SMTP(mail.Config{
			Host: cfg.SMTPHost, Port: cfg.SMTPPort, User: cfg.SMTPUser, Pass: cfg.SMTPPass, From: cfg.SMTPFrom,
		}))
		defer outbox.Close()
	}

	e, api, err := newServer(logger, cfg, repo, outbox, dist)
	if err != nil {
		return err
	}

	go flushVisits(ctx, api, logger)
	defer func() {
		// ctx has been cancelled by now.
		if err := api.FlushVisits(context.WithoutCancel(ctx)); err != nil {
			logger.Error("writing visits", "error", err)
		}
	}()

	logger.Info("starting server", "addr", cfg.Addr, "version", version.Version)
	return echo.StartConfig{
		Address:         cfg.Addr,
		HideBanner:      true,
		HidePort:        true,
		GracefulTimeout: 10 * time.Second,
		BeforeServeFunc: func(s *http.Server) error {
			s.ReadHeaderTimeout = 10 * time.Second
			return nil
		},
	}.Start(ctx, e)
}

// newServer builds Echo with its middleware and the one route table. It has
// no side effects, so tests build it too. A nil outbox turns mail off.
func newServer(logger *slog.Logger, cfg config.Config, repo *repository.Repo, outbox *mail.Outbox, dist fs.FS) (*echo.Echo, *handlers.API, error) {
	e := echo.NewWithConfig(echo.Config{
		Logger:           logger,
		HTTPErrorHandler: handlers.ErrorHandler(logger),
		IPExtractor:      clientIP(cfg.ClientIPHeader),
	})

	requestID, err := middleware.RequestIDConfig{}.ToMiddleware()
	if err != nil {
		return nil, nil, err
	}
	bodyLimit, err := middleware.BodyLimitConfig{LimitBytes: maxBodyBytes}.ToMiddleware()
	if err != nil {
		return nil, nil, err
	}
	secureCfg := middleware.DefaultSecureConfig
	if cfg.SecureCookies {
		secureCfg.HSTSMaxAge = int((365 * 24 * time.Hour).Seconds())
	}
	secure, err := secureCfg.ToMiddleware()
	if err != nil {
		return nil, nil, err
	}
	csrf, err := middleware.CSRFConfig{
		CookiePath:     "/",
		CookieSameSite: http.SameSiteLaxMode,
		CookieSecure:   cfg.SecureCookies,
		CookieHTTPOnly: true,
	}.ToMiddleware()
	if err != nil {
		return nil, nil, err
	}

	passkeys, err := handlers.NewPasskeys(cfg.BaseURL)
	if err != nil {
		return nil, nil, err
	}

	e.Use(middleware.Recover())
	e.Use(requestID)
	e.Use(requestLogger(logger))
	e.Use(bodyLimit)
	e.Use(secure)

	e.GET("/healthz", handlers.Healthz)

	if outbox == nil {
		// Nobody can confirm an email.
		repo.Limits.Unconfirmed = repo.Limits.Confirmed
	}

	apiGroup := e.Group("/api", csrf)
	api := &handlers.API{
		Repo:          repo,
		Logger:        logger,
		SecureCookies: cfg.SecureCookies,
		Hasher:        auth.NewHasher(0),
		Passkeys:      passkeys,
		Mail:          outbox,
		BaseURL:       cfg.BaseURL,
		SignupsOpen:   cfg.SignupsOpen,
		AdminEmail:    cfg.AdminEmail,
		Google:        cfg.GoogleClientID != "",
		GitHub:        cfg.GitHubClientID != "",
	}
	api.RegisterAccount(apiGroup)
	api.RegisterDocuments(apiGroup)
	api.RegisterUsage(apiGroup)
	apiGroup.RouteNotFound("/*", func(*echo.Context) error { return echo.ErrNotFound })

	handlers.RegisterSPA(e, dist)
	return e, api, nil
}

// clientIP reads the visitor's address from a header the hosting proxy sets.
// X-Forwarded-For will not do: on fly.io its last entry is the app's own
// address, so every visitor would share one rate limit.
func clientIP(header string) echo.IPExtractor {
	direct := echo.ExtractIPDirect()
	return func(req *http.Request) string {
		if header != "" {
			if ip, err := netip.ParseAddr(req.Header.Get(header)); err == nil {
				return ip.String()
			}
		}
		return direct(req)
	}
}

// purgeExpired deletes rows that can no longer be used, now and then daily.
func purgeExpired(ctx context.Context, repo *repository.Repo, logger *slog.Logger) {
	ticker := time.NewTicker(purgeInterval)
	defer ticker.Stop()
	for {
		if err := repo.PurgeExpired(ctx); err != nil && ctx.Err() == nil {
			logger.Error("purging expired rows", "error", err)
		}
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

// flushVisits writes the visits counted every minute.
func flushVisits(ctx context.Context, api *handlers.API, logger *slog.Logger) {
	ticker := time.NewTicker(visitInterval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			if err := api.FlushVisits(ctx); err != nil && ctx.Err() == nil {
				logger.Error("writing visits", "error", err)
			}
		}
	}
}

func requestLogger(logger *slog.Logger) echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c *echo.Context) error {
			req := c.Request()
			if req.URL.Path == "/healthz" {
				return next(c)
			}
			// Snapshot before next: the SPA fallback may rewrite the path.
			method, path, start := req.Method, req.URL.Path, time.Now()
			err := next(c)
			_, status := echo.ResolveResponseStatus(c.Response(), err)
			if err != nil {
				status = handlers.StatusCode(c, err)
			}
			logger.Info("request",
				"method", method,
				"path", path,
				"status", status,
				"duration", time.Since(start).String(),
				"requestId", c.Response().Header().Get(echo.HeaderXRequestID),
			)
			return err
		}
	}
}
