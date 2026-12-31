package handlers

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/labstack/echo/v5"

	"github.com/jwhumphries/app-base/auth"

	"github.com/jwhumphries/lilt/internal/model"
	"github.com/jwhumphries/lilt/internal/repository"
)

// maxPasskeyResponseBytes is far below the limit for other requests: a
// browser's response is a few KB.
const maxPasskeyResponseBytes = 16 * 1024

type ceremonyStart struct {
	Token     string          `json:"token"`
	PublicKey json.RawMessage `json:"publicKey"`
}

// NewPasskeys returns the passkeys of the site at baseURL. They are bound to
// its host.
func NewPasskeys(baseURL string) (*auth.Passkeys, error) {
	base, err := url.Parse(baseURL)
	if err != nil {
		return nil, fmt.Errorf("parse base url: %w", err)
	}
	return auth.NewPasskeys(auth.PasskeyConfig{
		ID: strings.ToLower(base.Hostname()), Name: "Lilt", Origins: []string{baseURL},
	})
}

func (a *API) beginPasskeySignIn(c *echo.Context) error {
	ceremony, err := a.Passkeys.BeginLogin()
	if err != nil {
		return err
	}
	return a.startCeremony(c, nil, ceremony)
}

func (a *API) finishPasskeySignIn(c *echo.Context) error {
	ceremony, response, err := a.finishCeremony(c)
	if errors.Is(err, repository.ErrNotFound) || (err == nil && ceremony.UserID != nil) {
		return errPasskeyRefused()
	}
	if err != nil {
		return err
	}

	ctx := c.Request().Context()
	var user model.User
	var passkeys []model.Passkey
	credential, err := a.Passkeys.FinishLogin(ceremony.Data, response, func(handle []byte) (auth.PasskeyUser, error) {
		var err error
		user, passkeys, err = a.Repo.UserByPasskeyHandle(ctx, handle)
		return passkeyUser(user, passkeys), err
	})
	switch {
	case errors.Is(err, auth.ErrPasskeyCloned):
		a.Logger.Warn("passkey may be cloned", "passkeyId", passkeyID(passkeys, credentialID(response)), "userId", user.ID)
		return errPasskeyRefused()
	case errors.Is(err, auth.ErrPasskeyRejected):
		a.Logger.Info("passkey sign-in rejected", "error", err)
		return errPasskeyRefused()
	case errors.Is(err, repository.ErrNotFound):
		return errPasskeyRefused()
	case err != nil:
		return err
	}

	err = a.Repo.RecordPasskeyUse(ctx, passkeyID(passkeys, credential.ID), credential.Data)
	if errors.Is(err, repository.ErrNotFound) {
		// Removed since it was read.
		return errPasskeyRefused()
	}
	if err != nil {
		return err
	}
	if err := a.startSession(c, user.ID); err != nil {
		return err
	}
	return a.sendUser(c, http.StatusOK, user)
}

func (a *API) beginPasskey(c *echo.Context) error {
	user := currentUser(c)
	passkeys, err := a.Repo.ListPasskeys(c.Request().Context(), user.ID)
	if err != nil {
		return err
	}
	if len(passkeys) >= repository.MaxPasskeys {
		return repository.ErrPasskeyLimit
	}
	ceremony, err := a.Passkeys.BeginRegistration(passkeyUser(user, passkeys))
	if err != nil {
		return err
	}
	return a.startCeremony(c, &user.ID, ceremony)
}

func (a *API) finishPasskey(c *echo.Context) error {
	user := currentUser(c)
	ceremony, response, err := a.finishCeremony(c)
	if errors.Is(err, repository.ErrNotFound) || (err == nil && (ceremony.UserID == nil || *ceremony.UserID != user.ID)) {
		return errPasskeyNotAdded()
	}
	if err != nil {
		return err
	}
	name := strings.TrimSpace(c.QueryParam("name"))
	if name == "" {
		name = "Passkey"
	}
	if err := checkLength("name", name, maxPasskeyNameLength); err != nil {
		return err
	}

	credential, err := a.Passkeys.FinishRegistration(passkeyUser(user, nil), ceremony.Data, response)
	if errors.Is(err, auth.ErrPasskeyRejected) {
		a.Logger.Info("passkey registration rejected", "error", err)
		return errPasskeyNotAdded()
	}
	if err != nil {
		return err
	}
	passkey, err := a.Repo.AddPasskey(c.Request().Context(), model.Passkey{
		UserID: user.ID, CredentialID: credential.ID, Name: name, Data: credential.Data,
	})
	if errors.Is(err, repository.ErrConflict) {
		return echo.NewHTTPError(http.StatusConflict, "that passkey has already been added")
	}
	if err != nil {
		return err
	}
	return c.JSON(http.StatusCreated, passkey)
}

func (a *API) renamePasskey(c *echo.Context) error {
	id, err := pathID(c)
	if err != nil {
		return err
	}
	var body struct {
		Name string `json:"name"`
	}
	if err := echo.BindBody(c, &body); err != nil {
		return err
	}
	name := strings.TrimSpace(body.Name)
	if name == "" {
		return unprocessable("enter a name")
	}
	if err := checkLength("name", name, maxPasskeyNameLength); err != nil {
		return err
	}
	passkey, err := a.Repo.RenamePasskey(c.Request().Context(), currentUser(c).ID, id, name)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, passkey)
}

func (a *API) deletePasskey(c *echo.Context) error {
	id, err := pathID(c)
	if err != nil {
		return err
	}
	if err := a.Repo.DeletePasskey(c.Request().Context(), currentUser(c).ID, id); err != nil {
		return err
	}
	return c.NoContent(http.StatusNoContent)
}

// startCeremony stores the server's half and sends the browser its own.
// userID is nil when signing in.
func (a *API) startCeremony(c *echo.Context, userID *uint, ceremony auth.PasskeyCeremony) error {
	token := auth.NewToken()
	_, err := a.Repo.CreateCeremony(c.Request().Context(), model.Ceremony{
		TokenHash: auth.HashToken(token),
		UserID:    userID,
		Data:      ceremony.Session,
		ExpiresAt: time.Now().Add(auth.PasskeyTTL),
	})
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, ceremonyStart{Token: token, PublicKey: ceremony.PublicKey})
}

// finishCeremony uses up the ceremony, whatever follows, and reads the
// browser's response.
func (a *API) finishCeremony(c *echo.Context) (model.Ceremony, []byte, error) {
	req := c.Request()
	ceremony, err := a.Repo.ConsumeCeremony(req.Context(), auth.HashToken(c.QueryParam("token")))
	if err != nil {
		return model.Ceremony{}, nil, err
	}
	response, err := io.ReadAll(http.MaxBytesReader(c.Response(), req.Body, maxPasskeyResponseBytes))
	var tooLarge *http.MaxBytesError
	if errors.As(err, &tooLarge) {
		return model.Ceremony{}, nil, echo.NewHTTPError(http.StatusRequestEntityTooLarge, "the passkey response is too large")
	}
	if err != nil {
		return model.Ceremony{}, nil, fmt.Errorf("read passkey response: %w", err)
	}
	return ceremony, response, nil
}

func passkeyUser(user model.User, passkeys []model.Passkey) auth.PasskeyUser {
	credentials := make([][]byte, len(passkeys))
	for i, passkey := range passkeys {
		credentials[i] = passkey.Data
	}
	return auth.PasskeyUser{
		Handle: user.WebAuthnID, Name: user.Email, DisplayName: user.DisplayName, Credentials: credentials,
	}
}

func passkeyID(passkeys []model.Passkey, credentialID []byte) uint {
	for _, passkey := range passkeys {
		if bytes.Equal(passkey.CredentialID, credentialID) {
			return passkey.ID
		}
	}
	return 0
}

// credentialID reads which passkey a response is from, or returns nil.
func credentialID(response []byte) []byte {
	var body struct {
		ID string `json:"id"`
	}
	if err := json.Unmarshal(response, &body); err != nil {
		return nil
	}
	id, err := base64.RawURLEncoding.DecodeString(body.ID)
	if err != nil {
		return nil
	}
	return id
}

// errPasskeyRefused is the one answer to every sign-in that fails, so that
// nothing shows which accounts exist.
func errPasskeyRefused() error {
	return echo.NewHTTPError(http.StatusUnauthorized, "that passkey did not work: try again, or sign in another way")
}

// errPasskeyNotAdded is not a 401, which the browser reads as signed out.
func errPasskeyNotAdded() error {
	return echo.NewHTTPError(http.StatusBadRequest, "the passkey was not added: try again")
}
