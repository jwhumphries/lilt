package handlers

import (
	"net/mail"
	"strings"
	"unicode/utf8"

	"github.com/jwhumphries/lilt/internal/repository"
)

const (
	minPasswordLength    = 8
	maxPasswordLength    = 200
	maxDisplayNameLength = 100
	maxPasskeyNameLength = 100
	maxEmailBytes        = 254
)

func parseEmail(input string) (string, error) {
	email := repository.NormalizeEmail(input)
	addr, err := mail.ParseAddress(email)
	// ParseAddress also accepts "Name <a@b>", so compare.
	if err != nil || addr.Address != email || len(email) > maxEmailBytes {
		return "", unprocessable("enter an email address like name@example.com")
	}
	return email, nil
}

func parseDisplayName(input string) (string, error) {
	name := strings.TrimSpace(input)
	if name == "" {
		return "", unprocessable("enter a name")
	}
	return name, checkLength("name", name, maxDisplayNameLength)
}

func checkNewPassword(password string) error {
	if n := utf8.RuneCountInString(password); n < minPasswordLength || n > maxPasswordLength {
		return unprocessable("choose a password of 8 to 200 characters")
	}
	return nil
}
