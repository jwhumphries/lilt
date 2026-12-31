package handlers

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"

	"github.com/labstack/echo/v5"
)

func TestSPA(t *testing.T) {
	fsys := fstest.MapFS{
		"index.html":       {Data: []byte("<html>app shell</html>")},
		"assets/app-1.js":  {Data: []byte("console.log('hi')")},
		"favicon.svg":      {Data: []byte("<svg/>")},
		"assets/nested/.x": {Data: []byte("")},
	}
	e := echo.New()
	RegisterSPA(e, fsys)

	tests := []struct {
		name      string
		path      string
		want      string
		wantCache string
	}{
		{name: "root serves index", path: "/", want: "app shell", wantCache: "no-cache"},
		{name: "asset is immutable", path: "/assets/app-1.js", want: "console.log", wantCache: "public, max-age=31536000, immutable"},
		{name: "other file served", path: "/favicon.svg", want: "<svg/>"},
		{name: "client route falls back to index", path: "/documents/42", want: "app shell", wantCache: "no-cache"},
		{name: "directory falls back to index", path: "/assets/nested", want: "app shell", wantCache: "no-cache"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			rec := httptest.NewRecorder()
			e.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, tt.path, nil))

			if rec.Code != http.StatusOK {
				t.Fatalf("status = %d, want 200", rec.Code)
			}
			if !strings.Contains(rec.Body.String(), tt.want) {
				t.Fatalf("body = %q, want it to contain %q", rec.Body, tt.want)
			}
			if got := rec.Header().Get("Cache-Control"); got != tt.wantCache {
				t.Fatalf("Cache-Control = %q, want %q", got, tt.wantCache)
			}
		})
	}
}

func TestSPACompression(t *testing.T) {
	text := strings.Repeat("console.log('hi')\n", 200)
	e := echo.New()
	RegisterSPA(e, fstest.MapFS{
		"index.html":         {Data: []byte("<html></html>")},
		"assets/app-1.js":    {Data: []byte(text)},
		"assets/words-1.gz":  {Data: []byte(text)},
		"assets/lora.woff2":  {Data: []byte(text)},
		"assets/short-1.css": {Data: []byte("a{}")},
	})

	tests := []struct {
		name   string
		path   string
		accept string
		want   string
	}{
		{name: "script", path: "/assets/app-1.js", accept: "gzip, br", want: "gzip"},
		{name: "client without gzip", path: "/assets/app-1.js"},
		{name: "dictionary is sent as it is", path: "/assets/words-1.gz", accept: "gzip"},
		{name: "font", path: "/assets/lora.woff2", accept: "gzip"},
		{name: "short file", path: "/assets/short-1.css", accept: "gzip"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodGet, tt.path, nil)
			req.Header.Set(echo.HeaderAcceptEncoding, tt.accept)
			rec := httptest.NewRecorder()
			e.ServeHTTP(rec, req)

			if got := rec.Header().Get(echo.HeaderContentEncoding); got != tt.want {
				t.Fatalf("Content-Encoding = %q, want %q", got, tt.want)
			}
			if tt.want == "gzip" && rec.Body.Len() >= len(text) {
				t.Fatalf("body is %d bytes, want fewer than %d", rec.Body.Len(), len(text))
			}
		})
	}
}

func TestSPAAnswersHead(t *testing.T) {
	e := echo.New()
	RegisterSPA(e, fstest.MapFS{"index.html": {Data: []byte("<html></html>")}})

	rec := httptest.NewRecorder()
	e.ServeHTTP(rec, httptest.NewRequest(http.MethodHead, "/documents", nil))

	if rec.Code != http.StatusOK {
		t.Fatalf("HEAD /documents status = %d, want 200", rec.Code)
	}
}

func TestSPAWithoutBuildIsNotFound(t *testing.T) {
	e := echo.New()
	RegisterSPA(e, fstest.MapFS{".gitkeep": {Data: nil}})

	rec := httptest.NewRecorder()
	e.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/", nil))

	if rec.Code != http.StatusNotFound {
		t.Fatalf("status = %d, want 404 when the frontend is not built", rec.Code)
	}
}
