package mail

import (
	"bufio"
	"bytes"
	"context"
	"errors"
	"log/slog"
	"net"
	"strings"
	"testing"
	"testing/synctest"
	"time"
)

func TestCompose(t *testing.T) {
	msg, err := compose("Lilt <lilt@lilt.test>", Message{To: "ann@lilt.test", Subject: "Hello", Body: "Open this."})
	if err != nil {
		t.Fatalf("compose: %v", err)
	}
	if envelope, err := msg.GetSender(false); err != nil || envelope != "<lilt@lilt.test>" {
		t.Errorf("envelope sender = %q, %v, want the bare address", envelope, err)
	}
	var out bytes.Buffer
	if _, err := msg.WriteTo(&out); err != nil {
		t.Fatalf("write message: %v", err)
	}
	for _, want := range []string{
		"From: \"Lilt\" <lilt@lilt.test>\r\n", "To: <ann@lilt.test>\r\n", "Subject: Hello\r\n",
		"Content-Type: text/plain; charset=UTF-8\r\n", "\r\n\r\nOpen this.",
	} {
		if !strings.Contains(out.String(), want) {
			t.Errorf("message lacks %q:\n%s", want, &out)
		}
	}
}

func TestComposeRefusesInjectedHeaders(t *testing.T) {
	for _, to := range []string{
		"ann@lilt.test\r\nBcc: eve@lilt.test",
		"ann@lilt.test\nBcc: eve@lilt.test",
		"ann@lilt.test, eve@lilt.test",
	} {
		if _, err := compose("lilt@lilt.test", Message{To: to}); err == nil {
			t.Errorf("compose accepted the recipient %q", to)
		}
	}
}

func listen(t *testing.T) (net.Listener, Config) {
	t.Helper()
	var lc net.ListenConfig
	listener, err := lc.Listen(t.Context(), "tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("listen: %v", err)
	}
	t.Cleanup(func() { _ = listener.Close() })
	addr, ok := listener.Addr().(*net.TCPAddr)
	if !ok {
		t.Fatalf("listener address = %v, want TCP", listener.Addr())
	}
	return listener, Config{Host: "127.0.0.1", Port: addr.Port, User: "resend", Pass: "secret", From: "lilt@lilt.test"}
}

func TestSMTPRefusesToGoOnWithoutTLS(t *testing.T) {
	listener, cfg := listen(t)
	received := make(chan string, 1)
	go func() {
		var got strings.Builder
		defer func() { received <- got.String() }()
		conn, err := listener.Accept()
		if err != nil {
			return
		}
		defer func() { _ = conn.Close() }()
		_, _ = conn.Write([]byte("220 plain ESMTP\r\n"))
		lines := bufio.NewScanner(conn)
		for lines.Scan() {
			got.WriteString(lines.Text() + "\n")
			reply := "250 ok\r\n"
			if strings.HasPrefix(lines.Text(), "EHLO") {
				reply = "250-plain\r\n250 AUTH PLAIN\r\n"
			}
			_, _ = conn.Write([]byte(reply))
		}
	}()

	ctx, cancel := context.WithTimeout(t.Context(), 5*time.Second)
	defer cancel()
	if err := SMTP(cfg)(ctx, Message{To: "ann@lilt.test"}); err == nil || !strings.Contains(err.Error(), "STARTTLS") {
		t.Errorf("send = %v, want a STARTTLS error", err)
	}
	cancel()
	if got := <-received; !strings.Contains(got, "EHLO") || strings.Contains(got, "AUTH") || strings.Contains(got, "MAIL") {
		t.Errorf("the server received %q, want only a greeting", got)
	}
}

func TestSMTPStopsWithItsContext(t *testing.T) {
	_, cfg := listen(t)
	send := SMTP(cfg)
	ctx, cancel := context.WithTimeout(t.Context(), 50*time.Millisecond)
	defer cancel()

	start := time.Now()
	if err := send(ctx, Message{To: "ann@lilt.test"}); err == nil {
		t.Fatal("sending to a silent server succeeded")
	}
	if took := time.Since(start); took > sendTimeout/2 {
		t.Fatalf("send took %v, want it to stop with its context", took)
	}
}

func hello(context.Context) (*Message, error) { return &Message{To: "ann@lilt.test"}, nil }

func TestOutboxIsBoundedAndCloseWaits(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		var logs bytes.Buffer
		sent := make(chan Message, maxInFlight)
		outbox := NewOutbox(slog.New(slog.NewTextHandler(&logs, nil)), func(_ context.Context, msg Message) error {
			time.Sleep(time.Second)
			sent <- msg
			return nil
		})
		for range maxInFlight {
			if err := outbox.Post(hello); err != nil {
				t.Fatalf("Post: %v", err)
			}
		}
		if err := outbox.Post(hello); !errors.Is(err, ErrBusy) || !strings.Contains(logs.String(), "dropping mail") {
			t.Fatalf("Post when full = %v, logs %q, want ErrBusy, logged", err, &logs)
		}

		outbox.Close()
		if len(sent) != maxInFlight {
			t.Fatalf("%d sent when Close returned, want %d", len(sent), maxInFlight)
		}
		if err := outbox.Post(hello); !errors.Is(err, ErrBusy) {
			t.Fatalf("Post after Close = %v, want ErrBusy", err)
		}
	})
}

func TestOutboxTimesOutAndLogs(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		var logs bytes.Buffer
		outbox := NewOutbox(slog.New(slog.NewTextHandler(&logs, nil)), func(ctx context.Context, _ Message) error {
			<-ctx.Done()
			return ctx.Err()
		})
		err := outbox.Post(func(context.Context) (*Message, error) {
			return &Message{To: "ann@lilt.test", Body: "https://lilt.test/verify?token=secret"}, nil
		})
		if err != nil {
			t.Fatalf("Post: %v", err)
		}
		start := time.Now()
		outbox.Close()
		if took := time.Since(start); took != sendTimeout {
			t.Fatalf("Close took %v, want %v", took, sendTimeout)
		}
		if got := logs.String(); !strings.Contains(got, "sending mail") || strings.Contains(got, "secret") {
			t.Fatalf("logs = %q, want the failure without the link", got)
		}
	})
}
