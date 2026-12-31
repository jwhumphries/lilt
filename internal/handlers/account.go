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
	byIP := rateLimit(visitor)
	g.POST("/auth/signup", a.signup, byIP)
	g.POST("/auth/login", a.login, byIP)
	g.POST("/auth/reset", a.requestReset, byIP)
	g.POST("/auth/reset/confirm", a.confirmReset, byIP)
	g.POST("/auth/verify", a.verifyEmail, byIP)
	g.POST("/auth/passkey/begin", a.beginPasskeySignIn, byIP)
	g.POST("/auth/passkey/finish", a.finishPasskeySignIn, byIP)
	g.POST("/auth/logout", a.logout)

	byUser := rateLimit(userKey)
	a.mailLimit = middleware.NewRateLimiterMemoryStoreWithConfig(middleware.RateLimiterMemoryStoreConfig{
		Rate: 1.0 / 60, Burst: 5, ExpiresIn: 10 * time.Minute,
	})
	me := g.Group("/me", a.RequireUser)
	me.GET("", a.getMe)
	me.PATCH("", a.updateMe, byUser)
	me.DELETE("", a.deleteMe)
	me.POST("/verify", a.resendVerification, byUser)
	me.PUT("/password", a.setPassword, byUser)
	me.DELETE("/password", a.removePassword)
	me.GET("/logins", a.listLogins)
	me.DELETE("/identities/:id", a.unlinkIdentity)
	me.POST("/passkeys/begin", a.beginPasskey)
	me.POST("/passkeys/finish", a.finishPasskey)
	me.PATCH("/passkeys/:id", a.renamePasskey)
	me.DELETE("/passkeys/:id", a.deletePasskey)
}

func (a *API) features(c *echo.Context) error {
	return c.JSON(http.StatusOK, struct {
		Google  bool `json:"google"`
		GitHub  bool `json:"github"`
		Email   bool `json:"email"`
		Signups bool `json:"signups"`
	}{a.Google, a.GitHub, a.Mail != nil, a.SignupsOpen})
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

// rateLimit allows each key 1 request per second with a burst of 5.
func rateLimit(key func(c *echo.Context) string) echo.MiddlewareFunc {
	return middleware.RateLimiterWithConfig(middleware.RateLimiterConfig{
		Store: middleware.NewRateLimiterMemoryStoreWithConfig(middleware.RateLimiterMemoryStoreConfig{Rate: 1, Burst: 5}),
		IdentifierExtractor: func(c *echo.Context) (string, error) {
			return key(c), nil
		},
		DenyHandler: func(*echo.Context, string, error) error {
			return echo.NewHTTPError(http.StatusTooManyRequests, "too many tries: wait a few seconds, then try again")
		},
	})
}
