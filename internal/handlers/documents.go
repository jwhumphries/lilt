package handlers

import (
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"time"
	"unicode/utf8"

	"github.com/labstack/echo/v5"

	"github.com/jwhumphries/lilt/internal/lyrics"
	"github.com/jwhumphries/lilt/internal/repository"
)

// Characters are code points and bytes are UTF-8, as frontend/src/editor/limits.ts
// counts them.
const (
	maxTitleLength       = 200
	maxContentBytes      = 200_000
	maxScratchpadBytes   = 100_000
	maxDescriptionLength = 2000
	maxRhymeSchemeLength = 100
	maxClientKeyLength   = 100
)

// RegisterDocuments adds the document and tag routes to the /api group.
func (a *API) RegisterDocuments(g *echo.Group) {
	// One limit for all changes. Autosave needs far less, also for several
	// documents that were edited offline.
	changes := rateLimit(2, 30, userKey, tooManyTries)
	documents := g.Group("/documents", a.RequireUser)
	documents.GET("", a.listDocuments)
	documents.POST("", a.createDocument, changes)
	documents.GET("/:id", a.getDocument)
	documents.PUT("/:id/content", a.saveDocument, changes)
	documents.PATCH("/:id", a.patchDocument, changes)
	documents.DELETE("/:id", a.deleteDocument, changes)
	documents.POST("/:id/duplicate", a.duplicateDocument, changes)

	tags := g.Group("/tags", a.RequireUser)
	tags.GET("", a.listTags)
	tags.POST("", a.createTag, changes)
	tags.PATCH("/:id", a.updateTag, changes)
	tags.DELETE("/:id", a.deleteTag, changes)
}

func (a *API) listDocuments(c *echo.Context) error {
	docs, err := a.Repo.ListDocuments(c.Request().Context(), currentUser(c).ID)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, docs)
}

func (a *API) createDocument(c *echo.Context) error {
	var body struct {
		Title      string `json:"title"`
		Content    string `json:"content"`
		Scratchpad string `json:"scratchpad"`
		ClientKey  string `json:"clientKey"`
	}
	if err := echo.BindBody(c, &body); err != nil {
		return err
	}
	if err := cleanText(&body.Title, &body.Content, &body.Scratchpad); err != nil {
		return err
	}
	if err := checkLength("clientKey", body.ClientKey, maxClientKeyLength); err != nil {
		return err
	}
	doc, created, err := a.Repo.CreateDocument(c.Request().Context(), currentUser(c).ID, repository.NewDocument{
		Title:      body.Title,
		Content:    body.Content,
		Scratchpad: body.Scratchpad,
		ClientKey:  body.ClientKey,
	})
	if err != nil {
		return err
	}
	if !created {
		return c.JSON(http.StatusOK, doc)
	}
	return c.JSON(http.StatusCreated, doc)
}

func (a *API) getDocument(c *echo.Context) error {
	id, err := pathID(c)
	if err != nil {
		return err
	}
	doc, err := a.Repo.GetDocument(c.Request().Context(), currentUser(c).ID, id)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, doc)
}

func (a *API) saveDocument(c *echo.Context) error {
	id, err := pathID(c)
	if err != nil {
		return err
	}
	var body struct {
		Title      *string `json:"title"`
		Content    *string `json:"content"`
		Scratchpad *string `json:"scratchpad"`
		Revision   *int    `json:"revision"`
	}
	if err := echo.BindBody(c, &body); err != nil {
		return err
	}
	// A field left out by mistake must not erase text.
	if body.Title == nil || body.Content == nil || body.Scratchpad == nil || body.Revision == nil {
		return unprocessable("title, content, scratchpad and revision are all needed")
	}
	if err := cleanText(body.Title, body.Content, body.Scratchpad); err != nil {
		return err
	}
	doc, err := a.Repo.SaveDocument(c.Request().Context(), currentUser(c).ID, id, repository.DocumentText{
		Title:      *body.Title,
		Content:    *body.Content,
		Scratchpad: *body.Scratchpad,
		Revision:   *body.Revision,
	})
	if errors.Is(err, repository.ErrConflict) {
		return c.JSON(http.StatusConflict, doc)
	}
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, struct {
		Revision  int       `json:"revision"`
		UpdatedAt time.Time `json:"updatedAt"`
	}{doc.Revision, doc.UpdatedAt})
}

func (a *API) patchDocument(c *echo.Context) error {
	id, err := pathID(c)
	if err != nil {
		return err
	}
	var body struct {
		Description *string `json:"description"`
		RhymeScheme *string `json:"rhymeScheme"`
		TagIDs      *[]uint `json:"tagIds"`
	}
	if err := echo.BindBody(c, &body); err != nil {
		return err
	}
	if body.Description != nil {
		if err := checkLength("description", *body.Description, maxDescriptionLength); err != nil {
			return err
		}
	}
	if body.RhymeScheme != nil {
		if err := checkLength("rhymeScheme", *body.RhymeScheme, maxRhymeSchemeLength); err != nil {
			return err
		}
	}
	doc, err := a.Repo.PatchDocument(c.Request().Context(), currentUser(c).ID, id, repository.DocumentPatch{
		Description: body.Description,
		RhymeScheme: body.RhymeScheme,
		TagIDs:      body.TagIDs,
	})
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, doc)
}

func (a *API) deleteDocument(c *echo.Context) error {
	id, err := pathID(c)
	if err != nil {
		return err
	}
	if err := a.Repo.DeleteDocument(c.Request().Context(), currentUser(c).ID, id); err != nil {
		return err
	}
	return c.NoContent(http.StatusNoContent)
}

func (a *API) duplicateDocument(c *echo.Context) error {
	id, err := pathID(c)
	if err != nil {
		return err
	}
	doc, err := a.Repo.DuplicateDocument(c.Request().Context(), currentUser(c).ID, id)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusCreated, doc)
}

// cleanText puts the three texts in their stored form, then checks their limits.
func cleanText(title, content, scratchpad *string) error {
	*title = lyrics.OneLine(*title)
	*content = lyrics.NormalizeNewlines(*content)
	*scratchpad = lyrics.NormalizeNewlines(*scratchpad)
	if err := checkLength("title", *title, maxTitleLength); err != nil {
		return err
	}
	if len(*content) > maxContentBytes {
		return unprocessable(fmt.Sprintf("content is over %d bytes", maxContentBytes))
	}
	if len(*scratchpad) > maxScratchpadBytes {
		return unprocessable(fmt.Sprintf("scratchpad is over %d bytes", maxScratchpadBytes))
	}
	return nil
}

func checkLength(field, value string, limit int) error {
	if utf8.RuneCountInString(value) > limit {
		return unprocessable(fmt.Sprintf("%s is over %d characters", field, limit))
	}
	return nil
}

func unprocessable(message string) error {
	return echo.NewHTTPError(http.StatusUnprocessableEntity, message)
}

// pathID reads the :id parameter. SQLite's ids are 63 bits.
func pathID(c *echo.Context) (uint, error) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 63)
	if err != nil {
		return 0, repository.ErrNotFound
	}
	return uint(id), nil
}
