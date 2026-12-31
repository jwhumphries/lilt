package handlers

import (
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"strconv"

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
	if errors.Is(err, repository.ErrSignupsClosed) {
		return http.StatusForbidden, "new accounts are closed for now"
	}
	var limit *repository.LimitError
	if errors.As(err, &limit) {
		return limitStatus(limit)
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

func limitStatus(limit *repository.LimitError) (int, string) {
	var what string
	switch limit.Reason {
	case repository.LimitDay:
		return http.StatusTooManyRequests, "you have saved a lot today: saving goes on tomorrow"
	case repository.LimitSiteDay:
		return http.StatusServiceUnavailable, "Lilt cannot save more today"
	case repository.LimitSiteFull:
		return http.StatusServiceUnavailable, "Lilt is out of room for now"
	case repository.LimitDocuments:
		what = thousands(limit.Max) + " documents"
	case repository.LimitStored:
		what = fmt.Sprintf("%d MB of text", limit.Max/1_000_000)
	case repository.LimitTags:
		what = thousands(limit.Max) + " tags"
	}
	more := " to add more"
	if limit.Unconfirmed {
		more = ", or confirm your email for more room"
	}
	return http.StatusUnprocessableEntity, fmt.Sprintf("you have reached %s: delete some%s", what, more)
}

func thousands(n int64) string {
	if n < 1000 {
		return strconv.FormatInt(n, 10)
	}
	return fmt.Sprintf("%s,%03d", thousands(n/1000), n%1000)
}
