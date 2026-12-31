// Package mail sends plain-text email over SMTP.
package mail

import (
	"context"
	"fmt"
	"net"

	gomail "github.com/wneessen/go-mail"
)

// Message is one email.
type Message struct {
	To, Subject, Body string
}

// SendFunc delivers one message before ctx is done.
type SendFunc func(ctx context.Context, msg Message) error

// Config holds the SMTP settings.
type Config struct {
	Host string
	Port int
	User string
	Pass string
	From string
}

// SMTP returns a SendFunc that delivers through the configured server.
func SMTP(cfg Config) SendFunc {
	return func(ctx context.Context, msg Message) error {
		m, err := compose(cfg.From, msg)
		if err != nil {
			return err
		}
		opts := []gomail.Option{
			gomail.WithPort(cfg.Port),
			gomail.WithTLSPolicy(gomail.TLSMandatory),
			gomail.WithTimeout(sendTimeout),
			gomail.WithDialContextFunc(dialUntilDone(ctx)),
		}
		if cfg.User != "" {
			opts = append(opts,
				gomail.WithSMTPAuth(gomail.SMTPAuthPlain),
				gomail.WithUsername(cfg.User),
				gomail.WithPassword(cfg.Pass),
			)
		}
		client, err := gomail.NewClient(cfg.Host, opts...)
		if err != nil {
			return fmt.Errorf("set up smtp client: %w", err)
		}
		if err := client.DialAndSendWithContext(ctx, m); err != nil {
			return fmt.Errorf("send mail: %w", err)
		}
		return nil
	}
}

func compose(from string, msg Message) (*gomail.Msg, error) {
	m := gomail.NewMsg()
	if err := m.From(from); err != nil {
		return nil, fmt.Errorf("set sender: %w", err)
	}
	if err := m.To(msg.To); err != nil {
		return nil, fmt.Errorf("set recipient: %w", err)
	}
	m.Subject(msg.Subject)
	m.SetBodyString(gomail.TypeTextPlain, msg.Body)
	return m, nil
}

// dialUntilDone closes the connection when ctx is done, because go-mail heeds
// the context only while dialling.
func dialUntilDone(ctx context.Context) gomail.DialContextFunc {
	return func(dialCtx context.Context, network, address string) (net.Conn, error) {
		conn, err := (&net.Dialer{}).DialContext(dialCtx, network, address)
		if err != nil {
			return nil, err
		}
		context.AfterFunc(ctx, func() { _ = conn.Close() })
		return conn, nil
	}
}
