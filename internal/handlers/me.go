package handlers

import (
	"net/http"

	"github.com/labstack/echo/v5"

	"github.com/jwhumphries/lilt/internal/model"
	"github.com/jwhumphries/lilt/internal/repository"
)

func (a *API) getMe(c *echo.Context) error {
	return a.sendUser(c, http.StatusOK, currentUser(c))
}

func (a *API) updateMe(c *echo.Context) error {
	var body struct {
		DisplayName *string `json:"displayName"`
		Email       *string `json:"email"`
	}
	if err := echo.BindBody(c, &body); err != nil {
		return err
	}
	user := currentUser(c)
	var update repository.UserUpdate
	if body.DisplayName != nil {
		name, err := parseDisplayName(*body.DisplayName)
		if err != nil {
			return err
		}
		update.DisplayName = &name
	}
	var token string
	if body.Email != nil {
		email, err := parseEmail(*body.Email)
		if err != nil {
			return err
		}
		if a.Mail != nil && email != user.Email {
			if !a.allowMail(userKey(c)) {
				return errTooMuchMail()
			}
			var row model.EmailToken
			token, row = newEmailToken(user.ID, model.PurposeVerify, email)
			update.VerifyToken = &row
		} else {
			update.Email = &email
		}
	}

	user, err := a.Repo.UpdateUser(c.Request().Context(), user.ID, update)
	if err != nil {
		return emailTaken(err)
	}
	if update.VerifyToken != nil {
		if err := a.mailVerifyLink(update.VerifyToken.Email, token); err != nil {
			return err
		}
	}
	return a.sendUser(c, http.StatusOK, user)
}

func (a *API) deleteMe(c *echo.Context) error {
	var body struct {
		Confirm string `json:"confirm"`
	}
	if err := echo.BindBody(c, &body); err != nil {
		return err
	}
	user := currentUser(c)
	if repository.NormalizeEmail(body.Confirm) != user.Email {
		return unprocessable("type your email address to delete your account")
	}
	if err := a.Repo.DeleteUser(c.Request().Context(), user.ID); err != nil {
		return err
	}
	a.clearSessionCookie(c)
	return c.NoContent(http.StatusNoContent)
}

func (a *API) setPassword(c *echo.Context) error {
	var body struct {
		Current  string `json:"current"`
		Password string `json:"password"`
	}
	if err := echo.BindBody(c, &body); err != nil {
		return err
	}
	if err := checkNewPassword(body.Password); err != nil {
		return err
	}
	ctx := c.Request().Context()
	session := currentSession(c)
	if session.User.PasswordHash != nil {
		ok, err := a.checkPassword(ctx, *session.User, body.Current)
		if err != nil {
			return err
		}
		if !ok {
			// Not 401, which the browser reads as signed out.
			return echo.NewHTTPError(http.StatusForbidden, "your current password is wrong")
		}
	}
	hash, err := a.Hasher.Hash(ctx, body.Password)
	if err != nil {
		return err
	}
	if err := a.Repo.SetPassword(ctx, session.UserID, hash, session.ID); err != nil {
		return err
	}
	return c.NoContent(http.StatusNoContent)
}

func (a *API) removePassword(c *echo.Context) error {
	if err := a.Repo.RemovePassword(c.Request().Context(), currentUser(c).ID); err != nil {
		return err
	}
	return c.NoContent(http.StatusNoContent)
}

func (a *API) listLogins(c *echo.Context) error {
	ctx, user := c.Request().Context(), currentUser(c)
	identities, err := a.Repo.ListIdentities(ctx, user.ID)
	if err != nil {
		return err
	}
	passkeys, err := a.Repo.ListPasskeys(ctx, user.ID)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, struct {
		HasPassword bool             `json:"hasPassword"`
		Identities  []model.Identity `json:"identities"`
		Passkeys    []model.Passkey  `json:"passkeys"`
	}{user.PasswordHash != nil, identities, passkeys})
}

func (a *API) unlinkIdentity(c *echo.Context) error {
	id, err := pathID(c)
	if err != nil {
		return err
	}
	if err := a.Repo.UnlinkIdentity(c.Request().Context(), currentUser(c).ID, id); err != nil {
		return err
	}
	return c.NoContent(http.StatusNoContent)
}
