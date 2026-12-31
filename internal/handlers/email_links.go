package handlers

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"time"

	"github.com/labstack/echo/v5"

	"github.com/jwhumphries/app-base/auth"

	"github.com/jwhumphries/lilt/internal/mail"
	"github.com/jwhumphries/lilt/internal/model"
	"github.com/jwhumphries/lilt/internal/repository"
)

const (
	verifyTTL = 24 * time.Hour
	resetTTL  = time.Hour
)

func (a *API) requestReset(c *echo.Context) error {
	if a.Mail == nil {
		return errMailOff()
	}
	var body struct {
		Email string `json:"email"`
	}
	if err := echo.BindBody(c, &body); err != nil {
		return err
	}
	email, err := parseEmail(body.Email)
	if err != nil {
		return err
	}
	if !a.allowMail(email) {
		a.Logger.Warn("dropping reset mail: too many to one address")
		return c.NoContent(http.StatusNoContent)
	}
	// The lookup is in the background too, so that the time taken does not
	// show whether the address has an account. The outbox logs a full queue.
	_ = a.Mail.Post(func(ctx context.Context) (*mail.Message, error) {
		user, err := a.Repo.UserByEmail(ctx, email)
		if errors.Is(err, repository.ErrNotFound) {
			return nil, nil
		}
		if err != nil {
			return nil, err
		}
		token, row := newEmailToken(user.ID, model.PurposeReset, email)
		if _, err := a.Repo.CreateEmailToken(ctx, row); err != nil {
			return nil, err
		}
		return &mail.Message{
			To:      email,
			Subject: "Reset your Lilt password",
			Body: fmt.Sprintf("Open this link to choose a new password:\n\n%s/reset/confirm?token=%s\n\n"+
				"It works once, for one hour. If you didn't ask for this, ignore this email.\n", a.BaseURL, token),
		}, nil
	})
	return c.NoContent(http.StatusNoContent)
}

func (a *API) confirmReset(c *echo.Context) error {
	var body struct {
		Token    string `json:"token"`
		Password string `json:"password"`
	}
	if err := echo.BindBody(c, &body); err != nil {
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
	if err := a.Repo.ResetPassword(ctx, auth.HashToken(body.Token), hash); err != nil {
		return deadLink(err)
	}
	return c.NoContent(http.StatusNoContent)
}

func (a *API) verifyEmail(c *echo.Context) error {
	var body struct {
		Token string `json:"token"`
	}
	if err := echo.BindBody(c, &body); err != nil {
		return err
	}
	if err := a.Repo.VerifyEmail(c.Request().Context(), auth.HashToken(body.Token)); err != nil {
		return deadLink(emailTaken(err))
	}
	return c.NoContent(http.StatusNoContent)
}

func (a *API) resendVerification(c *echo.Context) error {
	if a.Mail == nil {
		return errMailOff()
	}
	user := currentUser(c)
	if user.EmailVerifiedAt != nil {
		return echo.NewHTTPError(http.StatusConflict, "your email is already confirmed")
	}
	if !a.allowMail(userKey(c)) {
		return errTooMuchMail()
	}
	token, row := newEmailToken(user.ID, model.PurposeVerify, user.Email)
	if _, err := a.Repo.CreateEmailToken(c.Request().Context(), row); err != nil {
		return err
	}
	if err := a.mailVerifyLink(user.Email, token); err != nil {
		return err
	}
	return c.NoContent(http.StatusNoContent)
}

// newEmailToken returns the token for the link and the row to store.
func newEmailToken(userID uint, purpose model.EmailPurpose, email string) (string, model.EmailToken) {
	ttl := verifyTTL
	if purpose == model.PurposeReset {
		ttl = resetTTL
	}
	token := auth.NewToken()
	return token, model.EmailToken{
		TokenHash: auth.HashToken(token),
		UserID:    userID,
		Purpose:   purpose,
		Email:     email,
		ExpiresAt: time.Now().Add(ttl),
	}
}

// mailVerifyLink answers 503 when it cannot take more mail.
func (a *API) mailVerifyLink(email, token string) error {
	err := a.Mail.Post(func(context.Context) (*mail.Message, error) {
		return &mail.Message{
			To:      email,
			Subject: "Confirm your email for Lilt",
			Body: fmt.Sprintf("Open this link to confirm your email address:\n\n%s/verify?token=%s\n\n"+
				"It works once, for 24 hours. If you didn't ask for this, ignore this email.\n", a.BaseURL, token),
		}, nil
	})
	if err != nil {
		return echo.NewHTTPError(http.StatusServiceUnavailable, "could not send the email: try again in a minute").Wrap(err)
	}
	return nil
}

func deadLink(err error) error {
	if errors.Is(err, repository.ErrNotFound) {
		return echo.NewHTTPError(http.StatusBadRequest, "this link has expired or was already used: ask for a new one")
	}
	return err
}

func errMailOff() error {
	return echo.NewHTTPError(http.StatusNotFound, "email is not set up on this server")
}
