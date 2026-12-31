package handlers

import (
	"errors"
	"fmt"
	"log/slog"
	"net/http"

	"github.com/labstack/echo/v5"

	"github.com/jwhumphries/lilt/internal/repository"
)

// ErrorHandler maps errors to JSON {"message": ...} responses and logs
// every 5xx with its cause.
func ErrorHandler(logger *slog.Logger) echo.HTTPErrorHandler {
	return func(c *echo.Context, err error) {
		if resp, _ := echo.UnwrapResponse(c.Response()); resp != nil && resp.Committed {
			return
		}
		code, message := status(err)
		if code >= http.StatusInternalServerError {
			logger.Error("request failed",
				"error", err,
				"status", code,
				"method", c.Request().Method,
				"path", c.Request().URL.Path,
				"requestId", c.Response().Header().Get(echo.HeaderXRequestID),
			)
		}
		var sendErr error
		if c.Request().Method == http.MethodHead {
			sendErr = c.NoContent(code)
		} else {
			sendErr = c.JSON(code, map[string]string{"message": message})
		}
		if sendErr != nil {
			logger.Warn("sending error response", "error", sendErr)
		}
	}
}

// StatusCode is the status the browser gets for err.
func StatusCode(c *echo.Context, err error) int {
	if resp, _ := echo.UnwrapResponse(c.Response()); resp != nil && resp.Committed {
		return resp.Status
	}
	code, _ := status(err)
	return code
}

func status(err error) (int, string) {
	if errors.Is(err, repository.ErrNotFound) {
		return http.StatusNotFound, "not found"
	}
	if errors.Is(err, repository.ErrLastLogin) {
		return http.StatusConflict, "this is your only way to sign in"
	}
	if errors.Is(err, repository.ErrPasskeyLimit) {
		return http.StatusConflict, fmt.Sprintf("you already have %d passkeys: remove one first", repository.MaxPasskeys)
	}
	if errors.Is(err, repository.ErrConflict) {
		return http.StatusConflict, "already exists"
	}
	var he *echo.HTTPError
	if errors.As(err, &he) && he.Code != 0 {
		if he.Message != "" {
			return he.Code, he.Message
		}
		return he.Code, http.StatusText(he.Code)
	}
	if code := echo.StatusCode(err); code != 0 {
		return code, http.StatusText(code)
	}
	return http.StatusInternalServerError, http.StatusText(http.StatusInternalServerError)
}
