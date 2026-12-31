package handlers

import (
	"fmt"
	"net/http"
	"strings"
	"testing"

	"github.com/jwhumphries/lilt/internal/model"
)

func TestTagRoutes(t *testing.T) {
	_, e, ann, _ := newDocumentsTest(t)
	if rec := send(t, e, http.MethodGet, "/api/tags", ann); rec.Code != http.StatusOK || rec.Body.String() != "[]\n" {
		t.Fatalf("empty list = %d %s, want 200 []", rec.Code, rec.Body)
	}

	rec := sendJSON(t, e, http.MethodPost, "/api/tags", ann, object{"name": " Winter\t", "color": 3})
	if want := `{"id":1,"name":"Winter","color":3}` + "\n"; rec.Code != http.StatusCreated || rec.Body.String() != want {
		t.Fatalf("create = %d %s, want 201 %s", rec.Code, rec.Body, want)
	}
	decode[model.Tag](t, sendJSON(t, e, http.MethodPost, "/api/tags", ann, object{"name": "Été"}), http.StatusCreated)

	for _, step := range []struct {
		body object
		want string
	}{
		{object{"name": " winter "}, `{"id":1,"name":"winter","color":3}`},
		{object{"color": 6}, `{"id":1,"name":"winter","color":6}`},
		{object{}, `{"id":1,"name":"winter","color":6}`},
		{object{"color": nil}, `{"id":1,"name":"winter","color":null}`},
		{object{"name": nil, "color": 1}, `{"id":1,"name":"winter","color":1}`},
	} {
		rec := sendJSON(t, e, http.MethodPatch, "/api/tags/1", ann, step.body)
		if rec.Code != http.StatusOK || strings.TrimSpace(rec.Body.String()) != step.want {
			t.Errorf("patch %v = %d %s, want 200 %s", step.body, rec.Code, rec.Body, step.want)
		}
	}

	for _, name := range []string{"WINTER", "ÉTÉ "} {
		wantMessage(t, "create "+name, sendJSON(t, e, http.MethodPost, "/api/tags", ann, object{"name": name}), http.StatusConflict, "already exists")
	}
	wantMessage(t, "rename to a taken name", sendJSON(t, e, http.MethodPatch, "/api/tags/1", ann, object{"name": "éTé"}), http.StatusConflict, "already exists")

	wantStatus(t, "delete", send(t, e, http.MethodDelete, "/api/tags/1", ann), http.StatusNoContent)
	if tags := decode[[]model.Tag](t, send(t, e, http.MethodGet, "/api/tags", ann), http.StatusOK); len(tags) != 1 || tags[0].Name != "Été" {
		t.Errorf("tags = %+v, want only Été", tags)
	}
}

func TestTagLimits(t *testing.T) {
	_, e, ann, _ := newDocumentsTest(t)
	tag := decode[model.Tag](t, sendJSON(t, e, http.MethodPost, "/api/tags", ann,
		object{"name": " " + strings.Repeat("🌙", 50) + " ", "color": 1}), http.StatusCreated)
	path := fmt.Sprintf("/api/tags/%d", tag.ID)

	for _, tt := range []struct {
		body    object
		message string
	}{
		{object{"name": strings.Repeat("🌙", 51)}, "name is over 50 characters"},
		{object{"name": " \n "}, "a tag needs a name"},
		{object{"name": "x", "color": 0}, "color must be from 1 to 6"},
		{object{"name": "x", "color": 7}, "color must be from 1 to 6"},
	} {
		wantMessage(t, fmt.Sprint("create ", tt.body), sendJSON(t, e, http.MethodPost, "/api/tags", ann, tt.body), http.StatusUnprocessableEntity, tt.message)
		wantMessage(t, fmt.Sprint("patch ", tt.body), sendJSON(t, e, http.MethodPatch, path, ann, tt.body), http.StatusUnprocessableEntity, tt.message)
	}
	wantMessage(t, "create without a name", sendJSON(t, e, http.MethodPost, "/api/tags", ann, object{}), http.StatusUnprocessableEntity, "a tag needs a name")
}
