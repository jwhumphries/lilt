package handlers

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"regexp"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/labstack/echo/v5"

	"github.com/jwhumphries/app-base/auth"

	"github.com/jwhumphries/lilt/internal/mail"
	"github.com/jwhumphries/lilt/internal/model"
)

const (
	testPassword = "correct horse"
	tooManyTries = "too many tries: wait a few seconds, then try again"
)

type accountApp struct {
	api  *API
	e    *echo.Echo
	sent chan mail.Message
}

// newAccountApp serves the account routes with sign-ups open. Every request
// comes from its own address, so that only the rate limit tests meet the limit.
func newAccountApp(t *testing.T, mailOn bool) accountApp {
	t.Helper()
	api, e := newTestAPI(t)
	requests := 0
	e.IPExtractor = func(*http.Request) string {
		requests++
		return strconv.Itoa(requests)
	}
	app := accountApp{api: api, e: e, sent: make(chan mail.Message, 100)}
	api.Hasher = auth.NewHasher(0)
	api.BaseURL = "https://lilt.test"
	api.SignupsOpen = true
	passkeys, err := NewPasskeys(api.BaseURL)
	if err != nil {
		t.Fatalf("NewPasskeys: %v", err)
	}
	api.Passkeys = passkeys
	if mailOn {
		api.Mail = mail.NewOutbox(api.Logger, func(_ context.Context, msg mail.Message) error {
			app.sent <- msg
			return nil
		})
		t.Cleanup(func() {
			if !t.Failed() && len(app.sent) > 0 {
				t.Errorf("unexpected mail: %+v", <-app.sent)
			}
		})
		t.Cleanup(api.Mail.Close)
	}
	api.RegisterAccount(e.Group("/api"))
	return app
}

// want sends a request and stops the test unless it is answered with status.
func (a accountApp) want(t *testing.T, status int, method, path string, cookie *http.Cookie, body object) *httptest.ResponseRecorder {
	t.Helper()
	rec := sendJSON(t, a.e, method, path, cookie, body)
	if rec.Code != status {
		t.Fatalf("%s %s %.200v = %d %s, want %d", method, path, body, rec.Code, rec.Body, status)
	}
	return rec
}

func (a accountApp) wantBody(t *testing.T, want, path string, cookie *http.Cookie) {
	t.Helper()
	rec := a.want(t, http.StatusOK, http.MethodGet, path, cookie, nil)
	if got := strings.TrimSpace(rec.Body.String()); got != want {
		t.Errorf("GET %s = %s, want %s", path, got, want)
	}
}

// signup creates an account and returns its session and, with mail on, the
// token it was sent.
func (a accountApp) signup(t *testing.T, email string) (cookie *http.Cookie, verifyToken string) {
	t.Helper()
	rec := a.want(t, http.StatusCreated, http.MethodPost, "/api/auth/signup", nil,
		object{"email": email, "password": testPassword, "displayName": "Ann"})
	if a.api.Mail != nil {
		verifyToken = a.link(t, email, "/verify")
	}
	return sessionSet(rec), verifyToken
}

func (a accountApp) login(t *testing.T, status int, email, password string) *http.Cookie {
	t.Helper()
	return sessionSet(a.want(t, status, http.MethodPost, "/api/auth/login", nil, object{"email": email, "password": password}))
}

func (a accountApp) verify(t *testing.T, status int, token string) {
	t.Helper()
	a.want(t, status, http.MethodPost, "/api/auth/verify", nil, object{"token": token})
}

func (a accountApp) reset(t *testing.T, status int, token, password string) {
	t.Helper()
	a.want(t, status, http.MethodPost, "/api/auth/reset/confirm", nil, object{"token": token, "password": password})
}

func (a accountApp) resetLink(t *testing.T, email string) string {
	t.Helper()
	a.want(t, http.StatusNoContent, http.MethodPost, "/api/auth/reset", nil, object{"email": email})
	return a.link(t, email, "/reset/confirm")
}

// link waits for the next mail and returns the token in its link.
func (a accountApp) link(t *testing.T, to, path string) string {
	t.Helper()
	select {
	case msg := <-a.sent:
		match := regexp.MustCompile(`(?m)^https://lilt\.test(/\S+)\?token=(\S+)$`).FindStringSubmatch(msg.Body)
		if msg.To != to || match == nil || match[1] != path || !strings.Contains(msg.Body, "ignore this email") {
			t.Fatalf("mail = %+v, want a link to %s for %s", msg, path, to)
		}
		return match[2]
	case <-time.After(5 * time.Second):
		t.Fatalf("no mail to %s", to)
		return ""
	}
}

func (a accountApp) expiredToken(t *testing.T, userID uint, purpose model.EmailPurpose, email string) string {
	t.Helper()
	token, row := newEmailToken(userID, purpose, email)
	row.ExpiresAt = time.Now().Add(-time.Second)
	if _, err := a.api.Repo.CreateEmailToken(t.Context(), row); err != nil {
		t.Fatalf("create email token: %v", err)
	}
	return token
}

func (a accountApp) user(t *testing.T, email string) model.User {
	t.Helper()
	user, err := a.api.Repo.UserByEmail(t.Context(), email)
	if err != nil {
		t.Fatalf("get user %s: %v", email, err)
	}
	return user
}

func (a accountApp) linkIdentity(t *testing.T, userID uint) model.Identity {
	t.Helper()
	identity, err := a.api.Repo.LinkIdentity(t.Context(), userID,
		model.Identity{Provider: "github", Subject: strconv.FormatUint(uint64(userID), 10), Email: "gh@lilt.test"})
	if err != nil {
		t.Fatalf("link identity: %v", err)
	}
	return identity
}

func TestFeatures(t *testing.T) {
	for want, mailOn := range map[string]bool{
		`{"google":true,"github":false,"email":true,"signups":false}`:  true,
		`{"google":true,"github":false,"email":false,"signups":false}`: false,
	} {
		app := newAccountApp(t, mailOn)
		app.api.Google, app.api.SignupsOpen = true, false
		app.wantBody(t, want, "/api/features", nil)
	}
}

func TestAccountRoutesNeedASession(t *testing.T) {
	app := newAccountApp(t, true)
	for _, route := range []string{
		"GET /api/me", "PATCH /api/me", "DELETE /api/me", "POST /api/me/verify", "PUT /api/me/password",
		"DELETE /api/me/password", "GET /api/me/logins", "DELETE /api/me/identities/1",
		"POST /api/me/passkeys/begin", "POST /api/me/passkeys/finish", "PATCH /api/me/passkeys/1", "DELETE /api/me/passkeys/1",
	} {
		method, path, _ := strings.Cut(route, " ")
		app.want(t, http.StatusUnauthorized, method, path, nil, nil)
	}
}

func TestSignInRoutesShareALimitPerAddress(t *testing.T) {
	app := newAccountApp(t, true)
	ip := "203.0.113.1"
	app.e.IPExtractor = func(*http.Request) string { return ip }
	routes := []string{"/api/auth/signup", "/api/auth/reset", "/api/auth/reset/confirm", "/api/auth/verify", "/api/auth/reset"}
	for _, path := range routes {
		if rec := sendJSON(t, app.e, http.MethodPost, path, nil, nil); rec.Code == http.StatusTooManyRequests {
			t.Fatalf("%s was limited within the burst", path)
		}
	}
	for _, path := range append(routes, "/api/auth/login", "/api/auth/passkey/begin", "/api/auth/passkey/finish") {
		wantMessage(t, path, sendJSON(t, app.e, http.MethodPost, path, nil, nil), http.StatusTooManyRequests, tooManyTries)
	}
	app.want(t, http.StatusNoContent, http.MethodPost, "/api/auth/logout", nil, nil)
	ip = "203.0.113.2"
	app.want(t, http.StatusUnauthorized, http.MethodPost, "/api/auth/login", nil, nil)
}

func TestVisitor(t *testing.T) {
	for ip, want := range map[string]string{
		"203.0.113.9":        "203.0.113.9",
		"::ffff:203.0.113.9": "203.0.113.9",
		"2001:db8:1:2::1":    "2001:db8:1:2::/64",
		"2001:db8:1:2:f::9":  "2001:db8:1:2::/64",
		"2001:db8:1:3::1":    "2001:db8:1:3::/64",
		"fe80::1%en0":        "fe80::/64",
		"":                   "",
	} {
		e := echo.New()
		e.IPExtractor = func(*http.Request) string { return ip }
		var got string
		e.GET("/", func(c *echo.Context) error {
			got = visitor(c)
			return nil
		})
		send(t, e, http.MethodGet, "/", nil)
		if got != want {
			t.Errorf("visitor for %q = %q, want %q", ip, got, want)
		}
	}
}

func TestSignInLimitCoversAnIPv6Block(t *testing.T) {
	app := newAccountApp(t, false)
	ip := ""
	app.e.IPExtractor = func(*http.Request) string { return ip }
	for i := range 5 {
		ip = fmt.Sprintf("2001:db8:1:2::%d", i)
		app.want(t, http.StatusBadRequest, http.MethodPost, "/api/auth/verify", nil, nil)
	}
	ip = "2001:db8:1:2:ffff::1"
	app.want(t, http.StatusTooManyRequests, http.MethodPost, "/api/auth/verify", nil, nil)
	ip = "2001:db8:1:3::1"
	app.want(t, http.StatusBadRequest, http.MethodPost, "/api/auth/verify", nil, nil)
}

func TestCostlyAccountRoutesShareALimitPerUser(t *testing.T) {
	app := newAccountApp(t, true)
	ann, _ := app.signup(t, "ann@lilt.test")
	bob, _ := app.signup(t, "bob@lilt.test")
	for range 5 {
		app.want(t, http.StatusOK, http.MethodPatch, "/api/me", ann, nil)
	}
	for _, route := range []string{"PATCH /api/me", "PUT /api/me/password", "POST /api/me/verify"} {
		method, path, _ := strings.Cut(route, " ")
		wantMessage(t, route, sendJSON(t, app.e, method, path, ann, nil), http.StatusTooManyRequests, tooManyTries)
	}
	app.want(t, http.StatusOK, http.MethodGet, "/api/me", ann, nil)
	app.want(t, http.StatusOK, http.MethodPatch, "/api/me", bob, nil)
}
