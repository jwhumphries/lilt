package handlers

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strings"

	"github.com/labstack/echo/v5"

	"github.com/jwhumphries/lilt/internal/repository"
)

const (
	maxTagNameLength = 50
	maxTagColor      = 6
)

func (a *API) listTags(c *echo.Context) error {
	tags, err := a.Repo.ListTags(c.Request().Context(), currentUser(c).ID)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, tags)
}

func (a *API) createTag(c *echo.Context) error {
	var body struct {
		Name  string `json:"name"`
		Color *int   `json:"color"`
	}
	if err := echo.BindBody(c, &body); err != nil {
		return err
	}
	name, err := cleanTagName(body.Name)
	if err != nil {
		return err
	}
	if err := checkTagColor(body.Color); err != nil {
		return err
	}
	tag, err := a.Repo.CreateTag(c.Request().Context(), currentUser(c).ID, name, body.Color)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusCreated, tag)
}

func (a *API) updateTag(c *echo.Context) error {
	id, err := pathID(c)
	if err != nil {
		return err
	}
	var body struct {
		Name  *string       `json:"name"`
		Color optionalColor `json:"color"`
	}
	if err := echo.BindBody(c, &body); err != nil {
		return err
	}
	if body.Name != nil {
		name, err := cleanTagName(*body.Name)
		if err != nil {
			return err
		}
		body.Name = &name
	}
	if err := checkTagColor(body.Color.value); err != nil {
		return err
	}
	tag, err := a.Repo.UpdateTag(c.Request().Context(), currentUser(c).ID, id, repository.TagPatch{
		Name:     body.Name,
		SetColor: body.Color.set,
		Color:    body.Color.value,
	})
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, tag)
}

func (a *API) deleteTag(c *echo.Context) error {
	id, err := pathID(c)
	if err != nil {
		return err
	}
	if err := a.Repo.DeleteTag(c.Request().Context(), currentUser(c).ID, id); err != nil {
		return err
	}
	return c.NoContent(http.StatusNoContent)
}

// optionalColor tells null, which clears a color, from a missing field.
type optionalColor struct {
	set   bool
	value *int
}

// UnmarshalJSON runs only when the field is there.
func (o *optionalColor) UnmarshalJSON(data []byte) error {
	o.set = true
	return json.Unmarshal(data, &o.value)
}

func cleanTagName(name string) (string, error) {
	name = strings.TrimSpace(name)
	if name == "" {
		return "", unprocessable("a tag needs a name")
	}
	return name, checkLength("name", name, maxTagNameLength)
}

func checkTagColor(color *int) error {
	if color != nil && (*color < 1 || *color > maxTagColor) {
		return unprocessable(fmt.Sprintf("color must be from 1 to %d", maxTagColor))
	}
	return nil
}
