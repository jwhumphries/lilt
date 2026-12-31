package handlers

import (
	"log/slog"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/labstack/echo/v5"

	"github.com/jwhumphries/app-base/auth"

	"github.com/jwhumphries/lilt/internal/model"
	"github.com/jwhumphries/lilt/internal/repository"
)

// newTestAPI returns an API over an empty database and an Echo with the app's
// error handler, for tests to add routes to.
func newTestAPI(t *testing.T) (*API, *echo.Echo) {
	t.Helper()
	repo, err := repository.Open(":memory:")
	if err != nil {
		t.Fatalf("open repository: %v", err)
	}
	t.Cleanup(func() { _ = repo.Close() })
	logger := slog.New(slog.DiscardHandler)
	e := echo.New()
	e.HTTPErrorHandler = ErrorHandler(logger)
	return &API{Repo: repo, Logger: logger, SecureCookies: true}, e
}

func newTestUser(t *testing.T, api *API, email string) model.User {
	t.Helper()
	user, err := api.Repo.CreateUser(t.Context(), email, "Test", "hash")
	if err != nil {
		t.Fatalf("create user: %v", err)
	}
	return user
}

// signIn returns the cookie of a new session that expires after ttl.
func signIn(t *testing.T, api *API, userID uint, ttl time.Duration) *http.Cookie {
	t.Helper()
	token := auth.NewToken()
	_, err := api.Repo.CreateSession(t.Context(), model.Session{
		TokenHash: auth.HashToken(token), UserID: userID, ExpiresAt: time.Now().Add(ttl),
	})
	if err != nil {
		t.Fatalf("create session: %v", err)
	}
	return &http.Cookie{Name: sessionCookie, Value: token}
}

func send(t *testing.T, e *echo.Echo, method, path string, cookie *http.Cookie) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequestWithContext(t.Context(), method, path, nil)
	if cookie != nil {
		req.AddCookie(cookie)
	}
	rec := httptest.NewRecorder()
	e.ServeHTTP(rec, req)
	return rec
}

func sessionSet(rec *httptest.ResponseRecorder) *http.Cookie {
	for _, cookie := range rec.Result().Cookies() {
		if cookie.Name == sessionCookie {
			return cookie
		}
	}
	return nil
}

func TestSession(t *testing.T) {
	api, e := newTestAPI(t)
	user := newTestUser(t, api, "ann@lilt.test")
	e.POST("/in", func(c *echo.Context) error {
		if err := api.startSession(c, user.ID); err != nil {
			return err
		}
		return c.NoContent(http.StatusNoContent)
	})
	e.POST("/out", func(c *echo.Context) error {
		if err := api.endSession(c); err != nil {
			return err
		}
		return c.NoContent(http.StatusNoContent)
	})
	e.GET("/me", func(c *echo.Context) error {
		return api.sendUser(c, http.StatusOK, currentUser(c))
	}, api.RequireUser)

	cookie := sessionSet(send(t, e, http.MethodPost, "/in", nil))
	if cookie == nil || !cookie.HttpOnly || !cookie.Secure || cookie.SameSite != http.SameSiteLaxMode || cookie.Path != "/" {
		t.Fatalf("session cookie = %+v, want HttpOnly, Secure, Lax, path /", cookie)
	}
	rec := send(t, e, http.MethodGet, "/me", cookie)
	if want := `{"id":1,"email":"ann@lilt.test","emailVerified":false,"displayName":"Test","admin":false}` + "\n"; rec.Code != http.StatusOK || rec.Body.String() != want {
		t.Fatalf("GET /me = %d %s, want 200 %s", rec.Code, rec.Body, want)
	}
	if set := sessionSet(rec); set != nil {
		t.Fatalf("a new session was renewed: %+v", set)
	}

	out := send(t, e, http.MethodPost, "/out", cookie)
	if set := sessionSet(out); out.Code != http.StatusNoContent || set == nil || set.MaxAge >= 0 {
		t.Fatalf("sign out = %d with cookie %+v, want 204 and the cookie cleared", out.Code, set)
	}
	if rec := send(t, e, http.MethodGet, "/me", cookie); rec.Code != http.StatusUnauthorized {
		t.Fatalf("GET /me after signing out = %d, want 401", rec.Code)
	}
	if rec := send(t, e, http.MethodPost, "/out", cookie); rec.Code != http.StatusNoContent {
		t.Fatalf("signing out twice = %d, want 204", rec.Code)
	}
}

func TestRequireUser(t *testing.T) {
	api, e := newTestAPI(t)
	user := newTestUser(t, api, "ann@lilt.test")
	e.GET("/me", func(c *echo.Context) error { return c.NoContent(http.StatusNoContent) }, api.RequireUser)

	tests := []struct {
		name    string
		cookie  *http.Cookie
		want    int
		renewed bool
	}{
		{name: "no cookie", want: http.StatusUnauthorized},
		{name: "unknown token", cookie: &http.Cookie{Name: sessionCookie, Value: "nope"}, want: http.StatusUnauthorized},
		{name: "expired", cookie: signIn(t, api, user.ID, -time.Minute), want: http.StatusUnauthorized},
		{name: "used within the hour", cookie: signIn(t, api, user.ID, sessionTTL-30*time.Minute), want: http.StatusNoContent},
		{name: "used before that", cookie: signIn(t, api, user.ID, sessionTTL-2*time.Hour), want: http.StatusNoContent, renewed: true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			rec := send(t, e, http.MethodGet, "/me", tt.cookie)
			set := sessionSet(rec)
			if rec.Code != tt.want || (set != nil) != tt.renewed {
				t.Fatalf("GET /me = %d, renewed %v, want %d, %v", rec.Code, set != nil, tt.want, tt.renewed)
			}
			if !tt.renewed {
				return
			}
			if set.Value != tt.cookie.Value {
				t.Fatal("renewing changed the token")
			}
			session, err := api.Repo.SessionByTokenHash(t.Context(), auth.HashToken(set.Value))
			if err != nil || time.Until(session.ExpiresAt) < sessionTTL-time.Minute {
				t.Fatalf("renewed session = %+v, %v, want it to last %v", session, err, sessionTTL)
			}
		})
	}
}
