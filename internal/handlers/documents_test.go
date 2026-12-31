package handlers

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/labstack/echo/v5"

	"github.com/jwhumphries/lilt/internal/model"
)

type object = map[string]any

func newDocumentsTest(t *testing.T) (api *API, e *echo.Echo, ann, bob *http.Cookie) {
	t.Helper()
	api, e = newTestAPI(t)
	api.RegisterDocuments(e.Group("/api"))
	ann = signIn(t, api, newTestUser(t, api, "ann@lilt.test").ID, sessionTTL)
	bob = signIn(t, api, newTestUser(t, api, "bob@lilt.test").ID, sessionTTL)
	return api, e, ann, bob
}

func decode[T any](t *testing.T, rec *httptest.ResponseRecorder, status int) T {
	t.Helper()
	var value T
	if rec.Code != status {
		t.Fatalf("status = %d %.200s, want %d", rec.Code, rec.Body, status)
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &value); err != nil {
		t.Fatalf("decode %.200s: %v", rec.Body, err)
	}
	return value
}

func wantStatus(t *testing.T, what string, rec *httptest.ResponseRecorder, status int) {
	t.Helper()
	if rec.Code != status {
		t.Errorf("%s = %d %.200s, want %d", what, rec.Code, rec.Body, status)
	}
}

func wantMessage(t *testing.T, what string, rec *httptest.ResponseRecorder, status int, message string) {
	t.Helper()
	if want := fmt.Sprintf(`{"message":%q}`, message); rec.Code != status || strings.TrimSpace(rec.Body.String()) != want {
		t.Errorf("%s = %d %.200s, want %d %s", what, rec.Code, rec.Body, status, want)
	}
}

func addDocument(t *testing.T, e *echo.Echo, cookie *http.Cookie, body object) model.Document {
	t.Helper()
	return decode[model.Document](t, sendJSON(t, e, http.MethodPost, "/api/documents", cookie, body), http.StatusCreated)
}

func documentPath(doc model.Document) string {
	return fmt.Sprintf("/api/documents/%d", doc.ID)
}

func TestDocumentRoutes(t *testing.T) {
	_, e, ann, _ := newDocumentsTest(t)
	if rec := send(t, e, http.MethodGet, "/api/documents", ann); rec.Code != http.StatusOK || rec.Body.String() != "[]\n" {
		t.Fatalf("empty list = %d %s, want 200 []", rec.Code, rec.Body)
	}

	blank := decode[object](t, sendJSON(t, e, http.MethodPost, "/api/documents", ann, object{}), http.StatusCreated)
	if tags, ok := blank["tags"].([]any); !ok || len(tags) != 0 || blank["title"] != "" || blank["revision"] != 1.0 {
		t.Errorf("blank document = %v, want empty text, tags [] and revision 1", blank)
	}

	doc := addDocument(t, e, ann, object{"title": "Song", "content": "[Verse]\nHold the light", "scratchpad": "ideas"})
	if doc.Title != "Song" || doc.WordCount != 3 || doc.LineCount != 1 || doc.Scratchpad != "ideas" {
		t.Errorf("created = %+v, want the text sent, 3 words and 1 line", doc)
	}
	got := decode[model.Document](t, send(t, e, http.MethodGet, documentPath(doc), ann), http.StatusOK)
	if got.Content != doc.Content || got.Revision != 1 {
		t.Errorf("document = %+v, want %+v", got, doc)
	}

	list := decode[[]object](t, send(t, e, http.MethodGet, "/api/documents", ann), http.StatusOK)
	if len(list) != 2 || list[0]["title"] != "Song" {
		t.Fatalf("list = %v, want the newest of two first", list)
	}
	if _, ok := list[0]["content"]; ok {
		t.Error("the list includes the text")
	}

	rec := send(t, e, http.MethodPost, documentPath(doc)+"/duplicate", ann)
	if twin := decode[model.Document](t, rec, http.StatusCreated); twin.ID == doc.ID || twin.Content != doc.Content {
		t.Errorf("duplicate = %+v, want a new document with the same text", twin)
	}

	rec = send(t, e, http.MethodDelete, documentPath(doc), ann)
	if rec.Code != http.StatusNoContent || rec.Body.Len() != 0 {
		t.Errorf("delete = %d %s, want an empty 204", rec.Code, rec.Body)
	}
	wantMessage(t, "get after delete", send(t, e, http.MethodGet, documentPath(doc), ann), http.StatusNotFound, "not found")
}

func TestSaveDocument(t *testing.T) {
	_, e, ann, _ := newDocumentsTest(t)
	doc := addDocument(t, e, ann, object{"title": "Song", "content": "one"})
	path := documentPath(doc) + "/content"

	saved := decode[object](t, sendJSON(t, e, http.MethodPut, path, ann,
		object{"title": "New", "content": "one two", "scratchpad": "s", "revision": 1}), http.StatusOK)
	at, err := time.Parse(time.RFC3339, fmt.Sprint(saved["updatedAt"]))
	if len(saved) != 2 || saved["revision"] != 2.0 || err != nil || !at.After(doc.UpdatedAt) {
		t.Errorf("save = %v, want only revision 2 and a later updatedAt", saved)
	}

	for _, stale := range []int{-1, 0, 1, 3} {
		current := decode[object](t, sendJSON(t, e, http.MethodPut, path, ann,
			object{"title": "Lost", "content": "lost", "scratchpad": "", "revision": stale}), http.StatusConflict)
		if len(current) != 12 || current["content"] != "one two" || current["title"] != "New" || current["revision"] != 2.0 {
			t.Errorf("save from revision %d = %v, want the whole stored document", stale, current)
		}
	}

	for _, field := range []string{"title", "content", "scratchpad", "revision"} {
		body := object{"title": "", "content": "", "scratchpad": "", "revision": 2}
		delete(body, field)
		wantStatus(t, "save without "+field, sendJSON(t, e, http.MethodPut, path, ann, body), http.StatusUnprocessableEntity)
		body[field] = nil
		wantStatus(t, "save with null "+field, sendJSON(t, e, http.MethodPut, path, ann, body), http.StatusUnprocessableEntity)
	}
	got := decode[model.Document](t, send(t, e, http.MethodGet, documentPath(doc), ann), http.StatusOK)
	if got.Content != "one two" || got.Revision != 2 {
		t.Errorf("document = %+v, want the refused saves to change nothing", got)
	}
}

func TestPatchDocument(t *testing.T) {
	_, e, ann, _ := newDocumentsTest(t)
	doc := addDocument(t, e, ann, object{"title": "Song"})
	tag := decode[model.Tag](t, sendJSON(t, e, http.MethodPost, "/api/tags", ann, object{"name": "Folk"}), http.StatusCreated)

	steps := []struct {
		body                object
		description, scheme string
		tags                int
	}{
		{object{"description": "About light", "rhymeScheme": "AABB", "tagIds": []uint{tag.ID}}, "About light", "AABB", 1},
		{object{}, "About light", "AABB", 1},
		{object{"rhymeScheme": "ABAB"}, "About light", "ABAB", 1},
		{object{"description": ""}, "", "ABAB", 1},
		{object{"tagIds": []uint{}}, "", "ABAB", 0},
	}
	for _, step := range steps {
		got := decode[model.Document](t, sendJSON(t, e, http.MethodPatch, documentPath(doc), ann, step.body), http.StatusOK)
		if got.Description != step.description || got.RhymeScheme != step.scheme || len(got.Tags) != step.tags || got.Tags == nil ||
			got.Title != "Song" || got.Revision != 1 {
			t.Errorf("patch %v = %+v, want %+v", step.body, got, step)
		}
	}
}

func TestClientKey(t *testing.T) {
	_, e, ann, bob := newDocumentsTest(t)
	first := addDocument(t, e, ann, object{"content": "one", "clientKey": "k"})

	rec := sendJSON(t, e, http.MethodPost, "/api/documents", ann, object{"content": "two", "clientKey": "k"})
	if again := decode[model.Document](t, rec, http.StatusOK); again.ID != first.ID || again.Content != "one" || again.Revision != 1 {
		t.Errorf("repeated key = %+v, want the first document unchanged", again)
	}
	if theirs := addDocument(t, e, bob, object{"content": "two", "clientKey": "k"}); theirs.ID == first.ID {
		t.Error("another user's key matched")
	}
	for range 2 {
		wantStatus(t, "create with an empty key", sendJSON(t, e, http.MethodPost, "/api/documents", ann, object{"clientKey": ""}), http.StatusCreated)
	}
}

func TestLineEnds(t *testing.T) {
	_, e, ann, _ := newDocumentsTest(t)
	text := object{"title": "a\r\n\nb\rc", "content": "one\r\ntwo\r\rthree", "scratchpad": "x\ry\r\n", "revision": 1}
	check := func(what string, doc model.Document) {
		t.Helper()
		if doc.Title != "a b c" || doc.Content != "one\ntwo\n\nthree" || doc.Scratchpad != "x\ny\n" || doc.LineCount != 3 {
			t.Errorf("%s = %+v, want a title on one line and \\n line ends", what, doc)
		}
	}
	check("create", addDocument(t, e, ann, text))

	doc := addDocument(t, e, ann, object{})
	wantStatus(t, "save", sendJSON(t, e, http.MethodPut, documentPath(doc)+"/content", ann, text), http.StatusOK)
	check("save", decode[model.Document](t, send(t, e, http.MethodGet, documentPath(doc), ann), http.StatusOK))
}

func TestDocumentLimits(t *testing.T) {
	_, e, ann, _ := newDocumentsTest(t)
	const (
		moon = "🌙" // 1 character, 2 UTF-16 units, 4 bytes
		e2   = "é" // 2 bytes
	)
	tests := []struct {
		name, field, fits, over, message string
	}{
		{"title", "title", strings.Repeat(moon, 200), strings.Repeat(moon, 201), "title is over 200 characters"},
		{"title line ends", "title", strings.Repeat("a", 199) + "\r\n", strings.Repeat("a", 200) + "\r\n", "title is over 200 characters"},
		{"content", "content", strings.Repeat(e2, 100_000), strings.Repeat(e2, 100_000) + "a", "content is over 200000 bytes"},
		{"content line ends", "content", strings.Repeat("\r\n", 200_000), strings.Repeat("\r\n", 200_001), "content is over 200000 bytes"},
		{"scratchpad", "scratchpad", strings.Repeat(moon, 25_000), strings.Repeat(moon, 25_000) + "a", "scratchpad is over 100000 bytes"},
		{"clientKey", "clientKey", strings.Repeat(e2, 100), strings.Repeat(e2, 101), "clientKey is over 100 characters"},
		{"description", "description", strings.Repeat(moon, 2000), strings.Repeat(moon, 2001), "description is over 2000 characters"},
		{"rhymeScheme", "rhymeScheme", strings.Repeat(moon, 100), strings.Repeat(moon, 101), "rhymeScheme is over 100 characters"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if tt.field == "description" || tt.field == "rhymeScheme" {
				path := documentPath(addDocument(t, e, ann, object{}))
				wantStatus(t, "patch at the limit", sendJSON(t, e, http.MethodPatch, path, ann, object{tt.field: tt.fits}), http.StatusOK)
				wantMessage(t, "patch past it", sendJSON(t, e, http.MethodPatch, path, ann, object{tt.field: tt.over}),
					http.StatusUnprocessableEntity, tt.message)
				return
			}
			doc := addDocument(t, e, ann, object{tt.field: tt.fits})
			wantMessage(t, "create past the limit", sendJSON(t, e, http.MethodPost, "/api/documents", ann, object{tt.field: tt.over}),
				http.StatusUnprocessableEntity, tt.message)
			if tt.field == "clientKey" {
				return
			}
			body := object{"title": "", "content": "", "scratchpad": "", "revision": 1}
			body[tt.field] = tt.over
			wantMessage(t, "save past the limit", sendJSON(t, e, http.MethodPut, documentPath(doc)+"/content", ann, body),
				http.StatusUnprocessableEntity, tt.message)
			body[tt.field] = tt.fits
			wantStatus(t, "save at the limit", sendJSON(t, e, http.MethodPut, documentPath(doc)+"/content", ann, body), http.StatusOK)
		})
	}
}

// itemRoutes are the routes that name a document or tag, each with a body
// that its owner could send.
func itemRoutes(documentID, tagID any) []struct {
	method, path string
	body         object
} {
	document, tag := fmt.Sprintf("/api/documents/%v", documentID), fmt.Sprintf("/api/tags/%v", tagID)
	return []struct {
		method, path string
		body         object
	}{
		{http.MethodGet, document, nil},
		{http.MethodPut, document + "/content", object{"title": "x", "content": "x", "scratchpad": "x", "revision": 1}},
		{http.MethodPatch, document, object{"description": "x"}},
		{http.MethodPatch, document, object{}},
		{http.MethodPost, document + "/duplicate", nil},
		{http.MethodDelete, document, nil},
		{http.MethodPatch, tag, object{"name": "x"}},
		{http.MethodPatch, tag, object{}},
		{http.MethodDelete, tag, nil},
	}
}

func TestDocumentsAndTagsBelongToTheirUser(t *testing.T) {
	_, e, ann, bob := newDocumentsTest(t)
	doc := addDocument(t, e, ann, object{"title": "Song"})
	tag := decode[model.Tag](t, sendJSON(t, e, http.MethodPost, "/api/tags", ann, object{"name": "Folk"}), http.StatusCreated)

	for _, route := range itemRoutes(doc.ID, tag.ID) {
		rec := sendJSON(t, e, route.method, route.path, bob, route.body)
		wantMessage(t, route.method+" "+route.path, rec, http.StatusNotFound, "not found")
	}
	for _, path := range []string{"/api/documents", "/api/tags"} {
		if rec := send(t, e, http.MethodGet, path, bob); rec.Body.String() != "[]\n" {
			t.Errorf("GET %s = %s, want nothing of another user's", path, rec.Body)
		}
	}

	theirs := addDocument(t, e, bob, object{})
	rec := sendJSON(t, e, http.MethodPatch, documentPath(theirs), bob, object{"description": "x", "tagIds": []uint{tag.ID}})
	wantStatus(t, "patch with another user's tag", rec, http.StatusNotFound)
	if got := decode[model.Document](t, send(t, e, http.MethodGet, documentPath(theirs), bob), http.StatusOK); got.Description != "" || len(got.Tags) != 0 {
		t.Errorf("document = %+v, want the refused patch to change nothing", got)
	}

	if got := decode[model.Document](t, send(t, e, http.MethodGet, documentPath(doc), ann), http.StatusOK); got.Title != "Song" || got.Revision != 1 || got.Description != "" {
		t.Errorf("document = %+v, want it untouched", got)
	}
	if tags := decode[[]model.Tag](t, send(t, e, http.MethodGet, "/api/tags", ann), http.StatusOK); len(tags) != 1 || tags[0].Name != "Folk" {
		t.Errorf("tags = %+v, want them untouched", tags)
	}
}

func TestDocumentRoutesNeedASession(t *testing.T) {
	_, e, ann, _ := newDocumentsTest(t)
	doc := addDocument(t, e, ann, object{})
	for _, route := range itemRoutes(doc.ID, 1) {
		wantStatus(t, route.method+" "+route.path, sendJSON(t, e, route.method, route.path, nil, route.body), http.StatusUnauthorized)
	}
	for _, path := range []string{"/api/documents", "/api/tags"} {
		wantStatus(t, "GET "+path, send(t, e, http.MethodGet, path, nil), http.StatusUnauthorized)
		wantStatus(t, "POST "+path, sendJSON(t, e, http.MethodPost, path, nil, object{"name": "x"}), http.StatusUnauthorized)
	}
}

func TestMalformedIDs(t *testing.T) {
	api, e, _, _ := newDocumentsTest(t)
	for _, id := range []string{"x", "-1", "0", "1.5", "9223372036854775808", "99999999999999999999"} {
		// Someone new each time, to stay below the rate limit.
		ann := signIn(t, api, newTestUser(t, api, id+"@lilt.test").ID, sessionTTL)
		for _, route := range itemRoutes(id, id) {
			wantStatus(t, route.method+" "+route.path, sendJSON(t, e, route.method, route.path, ann, route.body), http.StatusNotFound)
		}
	}
}

func TestMalformedJSON(t *testing.T) {
	_, e, ann, _ := newDocumentsTest(t)
	doc := addDocument(t, e, ann, object{})
	tag := decode[model.Tag](t, sendJSON(t, e, http.MethodPost, "/api/tags", ann, object{"name": "Folk"}), http.StatusCreated)
	for _, route := range []struct{ method, path, wrongType string }{
		{http.MethodPost, "/api/documents", `{"title":1}`},
		{http.MethodPut, documentPath(doc) + "/content", `{"title":"","content":"","scratchpad":"","revision":"1"}`},
		{http.MethodPatch, documentPath(doc), `{"tagIds":[-1]}`},
		{http.MethodPost, "/api/tags", `{"name":"x","color":1.5}`},
		{http.MethodPatch, fmt.Sprintf("/api/tags/%d", tag.ID), `{"color":"1"}`},
	} {
		for _, body := range []string{`{"name":`, `[]`, route.wrongType} {
			req := httptest.NewRequestWithContext(t.Context(), route.method, route.path, strings.NewReader(body))
			req.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
			req.AddCookie(ann)
			rec := httptest.NewRecorder()
			e.ServeHTTP(rec, req)
			wantStatus(t, route.method+" "+route.path+" "+body, rec, http.StatusBadRequest)
		}
	}
}
