package mail

import (
	"context"
	"errors"
	"log/slog"
	"time"
)

const (
	maxInFlight = 16
	sendTimeout = 15 * time.Second
)

// ErrBusy is returned when too much mail is already on its way.
var ErrBusy = errors.New("too much mail in flight")

// Outbox sends mail in the background, a limited number at once.
type Outbox struct {
	logger *slog.Logger
	send   SendFunc
	slots  chan struct{}
}

// NewOutbox returns an Outbox that delivers with send.
func NewOutbox(logger *slog.Logger, send SendFunc) *Outbox {
	return &Outbox{logger: logger, send: send, slots: make(chan struct{}, maxInFlight)}
}

// Post runs prepare and sends the message it returns, both in the background.
// It sends nothing if prepare returns nil. It returns ErrBusy, and logs it, if
// there is no room.
func (o *Outbox) Post(prepare func(ctx context.Context) (*Message, error)) error {
	select {
	case o.slots <- struct{}{}:
	default:
		o.logger.Error("dropping mail", "error", ErrBusy)
		return ErrBusy
	}
	go func() {
		defer func() { <-o.slots }()
		ctx, cancel := context.WithTimeout(context.Background(), sendTimeout)
		defer cancel()
		msg, err := prepare(ctx)
		if err == nil && msg != nil {
			err = o.send(ctx, *msg)
		}
		if err != nil {
			o.logger.Error("sending mail", "error", err)
		}
	}()
	return nil
}

// Close waits for the mail in flight, which its timeout keeps short. Post
// returns ErrBusy afterwards.
func (o *Outbox) Close() {
	for range maxInFlight {
		o.slots <- struct{}{}
	}
}
