package repository

import (
	"path/filepath"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/jwhumphries/lilt/internal/model"
)

func TestSessionLifetime(t *testing.T) {
	repo := testRepo(t)
	ctx := t.Context()
	user := seedUser(t, repo, "a@example.com")
	live := seedSession(t, repo, user.ID, "live", time.Minute)
	seedSession(t, repo, user.ID, "expired", -time.Millisecond)

	session, err := repo.SessionByTokenHash(ctx, "live")
	noErr(t, "SessionByTokenHash", err)
	if session.ID != live.ID || session.User == nil || session.User.Email != user.Email || session.User.PasswordHash == nil {
		t.Errorf("SessionByTokenHash = %+v, want the session with its user", session)
	}
	for _, hash := range []string{"expired", "unknown"} {
		_, err = repo.SessionByTokenHash(ctx, hash)
		wantErr(t, hash+" session", err, ErrNotFound)
	}
	_, err = repo.CreateSession(ctx, model.Session{UserID: user.ID, TokenHash: "live", ExpiresAt: time.Now()})
	wantErr(t, "CreateSession with a used hash", err, ErrConflict)

	noErr(t, "ExtendSession", repo.ExtendSession(ctx, live.ID, time.Now().Add(time.Hour)))
	session, err = repo.SessionByTokenHash(ctx, "live")
	noErr(t, "SessionByTokenHash", err)
	if !session.ExpiresAt.After(live.ExpiresAt) {
		t.Errorf("ExpiresAt = %v, want later than %v", session.ExpiresAt, live.ExpiresAt)
	}
	noErr(t, "ExtendSession into the past", repo.ExtendSession(ctx, live.ID, time.Now()))
	_, err = repo.SessionByTokenHash(ctx, "live")
	wantErr(t, "a session that has just expired", err, ErrNotFound)
	wantErr(t, "ExtendSession", repo.ExtendSession(ctx, 99, time.Now()), ErrNotFound)
}

func TestDeleteSessions(t *testing.T) {
	repo := testRepo(t)
	ctx := t.Context()
	user, other := seedUser(t, repo, "a@example.com"), seedUser(t, repo, "b@example.com")
	keep := seedSession(t, repo, user.ID, "1", time.Hour)
	gone := seedSession(t, repo, user.ID, "2", time.Hour)
	seedSession(t, repo, user.ID, "3", time.Hour)
	seedSession(t, repo, other.ID, "4", time.Hour)

	for _, step := range []struct {
		name string
		run  func() error
		want int
	}{
		{"one", func() error { return repo.DeleteSession(ctx, gone.ID) }, 3},
		{"one again", func() error { return repo.DeleteSession(ctx, gone.ID) }, 3},
		{"all but one", func() error { return repo.DeleteUserSessions(ctx, user.ID, keep.ID) }, 2},
		{"all", func() error { return repo.DeleteUserSessions(ctx, user.ID, 0) }, 1},
	} {
		noErr(t, step.name, step.run())
		if n := countRows(t, repo, "sessions"); n != step.want {
			t.Errorf("after deleting %s: %d sessions, want %d", step.name, n, step.want)
		}
	}
}

func TestConsumeEmailToken(t *testing.T) {
	repo := testRepo(t)
	ctx := t.Context()
	user := seedUser(t, repo, "a@example.com")
	seedToken(t, repo, user, model.PurposeReset, "r", time.Hour)
	seedToken(t, repo, user, model.PurposeReset, "old", -time.Millisecond)

	_, err := repo.ConsumeEmailToken(ctx, "r", model.PurposeVerify)
	wantErr(t, "ConsumeEmailToken for another purpose", err, ErrNotFound)
	token, err := repo.ConsumeEmailToken(ctx, "r", model.PurposeReset)
	noErr(t, "ConsumeEmailToken", err)
	if token.UserID != user.ID || token.Email != user.Email || token.UsedAt == nil {
		t.Errorf("token = %+v, want the user, the email and a use time", token)
	}
	for _, hash := range []string{"r", "old", "unknown"} {
		_, err = repo.ConsumeEmailToken(ctx, hash, model.PurposeReset)
		wantErr(t, "ConsumeEmailToken "+hash, err, ErrNotFound)
	}
}

func TestConsumeCeremony(t *testing.T) {
	repo := testRepo(t)
	ctx := t.Context()
	user := seedUser(t, repo, "a@example.com")
	seedCeremony(t, repo, nil, "login", time.Hour)
	seedCeremony(t, repo, &user.ID, "register", time.Hour)
	seedCeremony(t, repo, nil, "old", -time.Millisecond)

	login, err := repo.ConsumeCeremony(ctx, "login")
	noErr(t, "ConsumeCeremony", err)
	if string(login.Data) != "challenge" || login.UserID != nil {
		t.Errorf("ceremony = %+v, want its data and no user", login)
	}
	register, err := repo.ConsumeCeremony(ctx, "register")
	noErr(t, "ConsumeCeremony", err)
	if register.UserID == nil || *register.UserID != user.ID {
		t.Errorf("ceremony user = %v, want %d", register.UserID, user.ID)
	}
	for _, hash := range []string{"login", "register", "old", "unknown"} {
		_, err = repo.ConsumeCeremony(ctx, hash)
		wantErr(t, "ConsumeCeremony "+hash, err, ErrNotFound)
	}
}

func TestNewCeremoniesReplaceExpiredOnes(t *testing.T) {
	repo := testRepo(t)
	for _, hash := range []string{"a", "b", "c"} {
		seedCeremony(t, repo, nil, hash, -time.Millisecond)
	}
	if n := countRows(t, repo, "ceremonies"); n != 1 {
		t.Errorf("%d expired ceremonies are kept, want only the newest", n)
	}
	seedCeremony(t, repo, nil, "live", time.Hour)
	seedCeremony(t, repo, nil, "live too", time.Hour)
	if n := countRows(t, repo, "ceremonies"); n != 2 {
		t.Errorf("%d ceremonies, want both live ones", n)
	}
}

func TestTokensAreUsedOnceUnderConcurrency(t *testing.T) {
	repo := openRepo(t, filepath.Join(t.TempDir(), "test.db"))
	ctx := t.Context()
	user := seedUser(t, repo, "a@example.com")
	seedToken(t, repo, user, model.PurposeVerify, "t", time.Hour)
	seedCeremony(t, repo, nil, "c", time.Hour)

	var tokens, ceremonies atomic.Int32
	var wg sync.WaitGroup
	for range 10 {
		wg.Go(func() {
			if _, err := repo.ConsumeEmailToken(ctx, "t", model.PurposeVerify); err == nil {
				tokens.Add(1)
			}
		})
		wg.Go(func() {
			if _, err := repo.ConsumeCeremony(ctx, "c"); err == nil {
				ceremonies.Add(1)
			}
		})
	}
	wg.Wait()
	if tokens.Load() != 1 || ceremonies.Load() != 1 {
		t.Errorf("consumed %d and %d times, want once each", tokens.Load(), ceremonies.Load())
	}
}

func TestPurgeExpired(t *testing.T) {
	repo := testRepo(t)
	ctx := t.Context()
	user := seedUser(t, repo, "a@example.com")
	for hash, ttl := range map[string]time.Duration{"live": time.Hour, "old": -time.Millisecond} {
		seedSession(t, repo, user.ID, hash, ttl)
		seedToken(t, repo, user, model.PurposeReset, hash, ttl)
		seedCeremony(t, repo, nil, hash, ttl)
	}
	seedToken(t, repo, user, model.PurposeVerify, "used", time.Hour)
	_, err := repo.ConsumeEmailToken(ctx, "used", model.PurposeVerify)
	noErr(t, "ConsumeEmailToken", err)

	noErr(t, "PurgeExpired", repo.PurgeExpired(ctx))
	for _, table := range []string{"sessions", "email_tokens", "ceremonies"} {
		var hashes []string
		noErr(t, "read "+table, repo.db.Table(table).Pluck("token_hash", &hashes).Error)
		if len(hashes) != 1 || hashes[0] != "live" {
			t.Errorf("%s = %q, want only live", table, hashes)
		}
	}
	if n := countRows(t, repo, "users"); n != 1 {
		t.Errorf("%d users, want 1", n)
	}
}
