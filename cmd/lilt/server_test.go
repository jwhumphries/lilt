package main

import (
	"bytes"
	"context"
	"errors"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"

	"github.com/labstack/echo/v5"
	"github.com/spf13/afero"

	"github.com/jwhumphries/lilt/internal/config"
	"github.com/jwhumphries/lilt/internal/mail"
	"github.com/jwhumphries/lilt/internal/repository"
)

type testApp struct {
	e    *echo.Echo
	logs *bytes.Buffer
}

func newTestApp(t *testing.T) testApp {
	t.Helper()
	logs := &bytes.Buffer{}
	logger := slog.New(slog.NewJSONHandler(logs, nil))
	dist := fstest.MapFS{"index.html": {Data: []byte("<html>app shell</html>")}}
	repo, err := repository.Open(":memory:")
	if err != nil {
		t.Fatalf("open repository: %v", err)
	}
	t.Cleanup(func() { _ = repo.Close() })
	cfg := config.Config{
		Addr: ":0", LogLevel: "info", DBPath: ":memory:", BaseURL: "http://localhost:8080", SignupsOpen: true, GitHubClientID: "id",
	}
	e, _, err := newServer(logger, cfg, repo, nil, dist)
	if err != nil {
		t.Fatalf("newServer: %v", err)
	}
	return testApp{e: e, logs: logs}
}

// do sends a request with the fetch metadata a same-origin browser sends.
func (a testApp) do(method, path, body string, header map[string]string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	req.Header.Set("Sec-Fetch-Site", "same-origin")
	if body != "" {
		req.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
	}
	for k, v := range header {
		req.Header.Set(k, v)
	}
	rec := httptest.NewRecorder()
	a.e.ServeHTTP(rec, req)
	return rec
}

func TestHealthz(t *testing.T) {
	app := newTestApp(t)

	rec := app.do(http.MethodGet, "/healthz", "", nil)

	if rec.Code != http.StatusOK || strings.TrimSpace(rec.Body.String()) != `{"status":"ok"}` {
		t.Fatalf("healthz = %d %s, want 200 {\"status\":\"ok\"}", rec.Code, rec.Body)
	}
	if got := rec.Header().Get(echo.HeaderXContentTypeOptions); got != "nosniff" {
		t.Fatalf("X-Content-Type-Options = %q, want nosniff", got)
	}
	if strings.Contains(app.logs.String(), "/healthz") {
		t.Fatalf("healthz was request-logged: %s", app.logs)
	}
}

func TestUnknownAPIPathIsJSON404(t *testing.T) {
	app := newTestApp(t)

	for _, method := range []string{http.MethodGet, http.MethodPost} {
		rec := app.do(method, "/api/nope", "", nil)

		if rec.Code != http.StatusNotFound {
			t.Fatalf("%s /api/nope status = %d, want 404", method, rec.Code)
		}
		if ct := rec.Header().Get(echo.HeaderContentType); !strings.HasPrefix(ct, echo.MIMEApplicationJSON) {
			t.Fatalf("%s /api/nope Content-Type = %q, want JSON", method, ct)
		}
	}
}

func TestFeaturesFollowTheConfig(t *testing.T) {
	app := newTestApp(t)

	rec := app.do(http.MethodGet, "/api/features", "", nil)

	want := `{"google":false,"github":true,"email":false,"signups":true}`
	if got := strings.TrimSpace(rec.Body.String()); rec.Code != http.StatusOK || got != want {
		t.Fatalf("features = %d %s, want 200 %s", rec.Code, got, want)
	}
}

func TestWithoutMailNobodyHasToConfirm(t *testing.T) {
	repo, err := repository.Open(":memory:")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = repo.Close() })
	logger := slog.New(slog.DiscardHandler)
	cfg := config.Config{BaseURL: "http://localhost:8080"}

	outbox := mail.NewOutbox(logger, func(context.Context, mail.Message) error { return nil })
	defer outbox.Close()
	if _, _, err := newServer(logger, cfg, repo, outbox, fstest.MapFS{}); err != nil || repo.Limits != repository.DefaultLimits() {
		t.Errorf("with mail, limits = %+v, %v; want the defaults", repo.Limits, err)
	}
	if _, _, err := newServer(logger, cfg, repo, nil, fstest.MapFS{}); err != nil || repo.Limits.Unconfirmed != repository.DefaultLimits().Confirmed {
		t.Errorf("without mail, limits = %+v, %v; want full room for everyone", repo.Limits, err)
	}
}

func TestVisitAndAdminRoutes(t *testing.T) {
	app := newTestApp(t)
	if rec := app.do(http.MethodPost, "/api/visit", `{"first":true}`, nil); rec.Code != http.StatusNoContent {
		t.Errorf("visit = %d %s, want 204", rec.Code, rec.Body)
	}
	unknown := app.do(http.MethodGet, "/api/nope", "", nil).Body.String()
	if rec := app.do(http.MethodGet, "/api/admin/stats", "", nil); rec.Code != http.StatusNotFound || rec.Body.String() != unknown {
		t.Errorf("stats = %d %s, want the same as an unknown route", rec.Code, rec.Body)
	}
}

func TestSPAFallbackServesIndex(t *testing.T) {
	app := newTestApp(t)

	rec := app.do(http.MethodGet, "/documents/42", "", nil)

	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "app shell") {
		t.Fatalf("GET /documents/42 = %d %s, want index.html", rec.Code, rec.Body)
	}
}

func TestRequestsAreLogged(t *testing.T) {
	app := newTestApp(t)

	app.do(http.MethodPost, "/api/nope", "{}", nil)

	if !strings.Contains(app.logs.String(), `"msg":"request","method":"POST","path":"/api/nope","status":404`) {
		t.Fatalf("request log missing the call: %s", app.logs)
	}
}

func TestRequestLogHasTheStatusSent(t *testing.T) {
	app := newTestApp(t)
	app.e.GET("/api/gone", func(*echo.Context) error { return repository.ErrNotFound })

	rec := app.do(http.MethodGet, "/api/gone", "", nil)

	if rec.Code != http.StatusNotFound || !strings.Contains(app.logs.String(), `"path":"/api/gone","status":404`) {
		t.Fatalf("sent %d, logged %s, want 404 in both", rec.Code, app.logs)
	}
}

func TestCSRFRejectsCrossSite(t *testing.T) {
	app := newTestApp(t)

	rec := app.do(http.MethodPost, "/api/nope", `{"body":"x"}`, map[string]string{"Sec-Fetch-Site": "cross-site"})

	if rec.Code != http.StatusForbidden {
		t.Fatalf("cross-site POST = %d, want 403", rec.Code)
	}
}

func TestBodyLimit(t *testing.T) {
	app := newTestApp(t)

	rec := app.do(http.MethodPost, "/api/nope", `{"body":"`+strings.Repeat("x", maxBodyBytes)+`"}`, nil)

	if rec.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("oversized POST = %d, want 413", rec.Code)
	}
}

func TestServerErrorIsLoggedWithCause(t *testing.T) {
	app := newTestApp(t)
	app.e.GET("/api/broken", func(*echo.Context) error { return errors.New("disk on fire") })

	rec := app.do(http.MethodGet, "/api/broken", "", nil)

	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("status = %d, want 500", rec.Code)
	}
	if got := strings.TrimSpace(rec.Body.String()); got != `{"message":"Internal Server Error"}` {
		t.Fatalf("body = %s, want a generic message", got)
	}
	logs := app.logs.String()
	if !strings.Contains(logs, `"msg":"request failed"`) || !strings.Contains(logs, "disk on fire") {
		t.Fatalf("5xx not logged with its cause: %s", logs)
	}
}

func TestClientIP(t *testing.T) {
	tests := []struct {
		name, header, value, want string
	}{
		{name: "no header configured", value: "203.0.113.9", want: "192.0.2.1"},
		{name: "configured", header: "Fly-Client-IP", value: "203.0.113.9", want: "203.0.113.9"},
		{name: "ipv6", header: "Fly-Client-IP", value: "2001:db8::1", want: "2001:db8::1"},
		{name: "missing", header: "Fly-Client-IP", want: "192.0.2.1"},
		{name: "not an address", header: "Fly-Client-IP", value: "nonsense", want: "192.0.2.1"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodGet, "/", nil)
			req.Header.Set("X-Forwarded-For", "198.51.100.7, 66.241.0.1")
			req.Header.Set("Fly-Client-IP", tt.value)
			if got := clientIP(tt.header)(req); got != tt.want {
				t.Fatalf("clientIP = %q, want %q", got, tt.want)
			}
		})
	}
}

func TestVersionFlag(t *testing.T) {
	cmd := newRootCmd(afero.NewMemMapFs())
	out := &bytes.Buffer{}
	cmd.SetOut(out)
	cmd.SetArgs([]string{"--version"})

	if err := cmd.Execute(); err != nil {
		t.Fatalf("--version: %v", err)
	}
	if got := out.String(); got != "lilt version dev\n" {
		t.Fatalf("--version printed %q", got)
	}
}
