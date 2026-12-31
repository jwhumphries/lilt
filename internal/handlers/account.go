package handlers

import (
	"net/http"
	"net/netip"
	"strconv"
	"time"

	"github.com/labstack/echo/v5"
	"github.com/labstack/echo/v5/middleware"
)

// RegisterAccount adds the sign-in and account routes to the /api group.
func (a *API) RegisterAccount(g *echo.Group) {
	g.GET("/features", a.features)

	// One limit for all of these, so that switching routes gains no tries.
	byIP := rateLimit(1, 5, visitor, tooManyTries)
	g.POST("/auth/signup", a.signup, byIP)
	g.POST("/auth/login", a.login, byIP)
	g.POST("/auth/reset", a.requestReset, byIP)
	g.POST("/auth/reset/confirm", a.confirmReset, byIP)
	g.POST("/auth/verify", a.verifyEmail, byIP)
	g.POST("/auth/passkey/begin", a.beginPasskeySignIn, byIP)
	g.POST("/auth/passkey/finish", a.finishPasskeySignIn, byIP)
	g.POST("/auth/logout", a.logout)

	byUser := rateLimit(1, 5, userKey, tooManyTries)
	// Cheap, but each still writes to the database.
	changes := rateLimit(1, 30, userKey, tooManyTries)
	a.mailLimit = middleware.NewRateLimiterMemoryStoreWithConfig(middleware.RateLimiterMemoryStoreConfig{
		Rate: 1.0 / 60, Burst: 5, ExpiresIn: 10 * time.Minute,
	})
	me := g.Group("/me", a.RequireUser)
	me.GET("", a.getMe)
	me.PATCH("", a.updateMe, byUser)
	me.DELETE("", a.deleteMe)
	me.POST("/verify", a.resendVerification, byUser)
	me.PUT("/password", a.setPassword, byUser)
	me.DELETE("/password", a.removePassword, changes)
	me.GET("/logins", a.listLogins)
	me.DELETE("/identities/:id", a.unlinkIdentity, changes)
	me.POST("/passkeys/begin", a.beginPasskey, changes)
	me.POST("/passkeys/finish", a.finishPasskey, changes)
	me.PATCH("/passkeys/:id", a.renamePasskey, changes)
	me.DELETE("/passkeys/:id", a.deletePasskey, changes)
}

func (a *API) features(c *echo.Context) error {
	signups, err := a.signupsAllowed(c.Request().Context())
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, struct {
		Google  bool `json:"google"`
		GitHub  bool `json:"github"`
		Email   bool `json:"email"`
		Signups bool `json:"signups"`
	}{a.Google, a.GitHub, a.Mail != nil, signups})
}

// visitor is the address to limit. One person usually holds a whole IPv6 /64.
func visitor(c *echo.Context) string {
	addr, err := netip.ParseAddr(c.RealIP())
	if err != nil {
		return c.RealIP()
	}
	addr = addr.Unmap()
	if addr.Is4() {
		return addr.String()
	}
	return netip.PrefixFrom(addr.WithZone(""), 64).Masked().String()
}

func userKey(c *echo.Context) string {
	return strconv.FormatUint(uint64(currentUser(c).ID), 10)
}

// allowMail reports whether key, a recipient or a user, may cause another mail.
func (a *API) allowMail(key string) bool {
	ok, err := a.mailLimit.Allow(key)
	return ok && err == nil
}

func errTooMuchMail() error {
	return echo.NewHTTPError(http.StatusTooManyRequests, "too many emails: wait a few minutes, then try again")
}

func tooManyTries(*echo.Context) error {
	return echo.NewHTTPError(http.StatusTooManyRequests, "too many tries: wait a few seconds, then try again")
}

// rateLimit allows each key so many requests per second, with a burst. deny
// answers the others.
func rateLimit(perSecond float64, burst int, key func(c *echo.Context) string, deny echo.HandlerFunc) echo.MiddlewareFunc {
	return middleware.RateLimiterWithConfig(middleware.RateLimiterConfig{
		Store: middleware.NewRateLimiterMemoryStoreWithConfig(middleware.RateLimiterMemoryStoreConfig{Rate: perSecond, Burst: burst}),
		IdentifierExtractor: func(c *echo.Context) (string, error) {
			return key(c), nil
		},
		DenyHandler: func(c *echo.Context, _ string, _ error) error {
			return deny(c)
		},
	})
}
