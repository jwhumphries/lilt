package handlers

import (
	"context"
	"errors"
	"net/http"
	"unicode/utf8"

	"github.com/labstack/echo/v5"

	"github.com/jwhumphries/lilt/internal/model"
	"github.com/jwhumphries/lilt/internal/repository"
)

func (a *API) signup(c *echo.Context) error {
	// Asked again when the account is stored; this saves hashing a password.
	if allowed, err := a.signupsAllowed(c.Request().Context()); err != nil {
		return err
	} else if !allowed {
		return repository.ErrSignupsClosed
	}
	var body struct {
		Email       string `json:"email"`
		Password    string `json:"password"`
		DisplayName string `json:"displayName"`
	}
	if err := echo.BindBody(c, &body); err != nil {
		return err
	}
	email, err := parseEmail(body.Email)
	if err != nil {
		return err
	}
	name, err := parseDisplayName(body.DisplayName)
	if err != nil {
		return err
	}
	if err := checkNewPassword(body.Password); err != nil {
		return err
	}

	ctx := c.Request().Context()
	hash, err := a.Hasher.Hash(ctx, body.Password)
	if err != nil {
		return err
	}
	user, err := a.Repo.CreateUser(ctx, email, name, hash)
	if err != nil {
		return emailTaken(err)
	}
	if a.Mail != nil {
		token, row := newEmailToken(user.ID, model.PurposeVerify, email)
		if _, err := a.Repo.CreateEmailToken(ctx, row); err != nil {
			return err
		}
		// The account exists either way, and the link can be sent again.
		_ = a.mailVerifyLink(email, token)
	}
	if err := a.startSession(c, user.ID); err != nil {
		return err
	}
	return a.sendUser(c, http.StatusCreated, user)
}

func (a *API) login(c *echo.Context) error {
	var body struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := echo.BindBody(c, &body); err != nil {
		return err
	}
	ctx := c.Request().Context()
	user, err := a.Repo.UserByEmail(ctx, body.Email)
	if err != nil && !errors.Is(err, repository.ErrNotFound) {
		return err
	}
	ok, err := a.checkPassword(ctx, user, body.Password)
	if err != nil {
		return err
	}
	if !ok {
		return echo.NewHTTPError(http.StatusUnauthorized, "wrong email or password")
	}
	if err := a.startSession(c, user.ID); err != nil {
		return err
	}
	return a.sendUser(c, http.StatusOK, user)
}

func (a *API) logout(c *echo.Context) error {
	if err := a.endSession(c); err != nil {
		return err
	}
	return c.NoContent(http.StatusNoContent)
}

// checkPassword takes as long for a user who does not exist or has no
// password as for any other.
func (a *API) checkPassword(ctx context.Context, user model.User, password string) (bool, error) {
	if utf8.RuneCountInString(password) > maxPasswordLength {
		return false, nil
	}
	var hash string
	if user.PasswordHash != nil {
		hash = *user.PasswordHash
	}
	return a.Hasher.Verify(ctx, password, hash)
}

func emailTaken(err error) error {
	if errors.Is(err, repository.ErrConflict) {
		return echo.NewHTTPError(http.StatusConflict, "that email already has an account")
	}
	return err
}
