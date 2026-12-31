package repository

import (
	"testing"
)

func TestStatsDays(t *testing.T) {
	repo := limitedRepo(t)
	ctx := t.Context()
	stats, err := repo.Stats(ctx)
	noErr(t, "Stats", err)
	if len(stats.Days) != 1 || stats.Days[0].Day != today() {
		t.Errorf("days with nothing counted = %+v, want today", stats.Days)
	}

	noErr(t, "AddVisits", repo.AddVisits(ctx, daysAgo(3), 5, 2))
	noErr(t, "AddVisits", repo.AddVisits(ctx, daysAgo(3), 1, 1))
	stats, err = repo.Stats(ctx)
	noErr(t, "Stats", err)
	if len(stats.Days) != 4 || stats.Days[0].Visits != 6 || stats.Days[0].Visitors != 3 || stats.Days[1].Visits != 0 || stats.Days[1].Day != daysAgo(2) {
		t.Errorf("days = %+v, want four from the first counted, with empty ones", stats.Days)
	}

	noErr(t, "AddVisits", repo.AddVisits(ctx, daysAgo(90), 5, 2))
	stats, err = repo.Stats(ctx)
	noErr(t, "Stats", err)
	if len(stats.Days) != 30 || stats.Days[0].Day != daysAgo(29) {
		t.Errorf("days = %+v, want 30", stats.Days)
	}
}

func TestActiveDays(t *testing.T) {
	repo := limitedRepo(t)
	ctx := t.Context()
	user := seedUser(t, repo, "a@example.com")
	for _, back := range []int{23, 6, 1} { // 30, 7 and 1 days ago
		noErr(t, "MarkActive", repo.MarkActive(ctx, user.ID))
		noErr(t, "MarkActive again", repo.MarkActive(ctx, user.ID))
		moveDays(t, repo, back)
	}
	check := func(active, days int64) {
		t.Helper()
		stats, err := repo.Stats(ctx)
		noErr(t, "Stats", err)
		users, err := repo.UserUsage(ctx)
		noErr(t, "UserUsage", err)
		if stats.Users.Active != active || users[0].ActiveDays != days || users[0].LastActive == nil || *users[0].LastActive != daysAgo(1) {
			t.Errorf("active = %d, user = %+v; want %d and %d days, last yesterday", stats.Users.Active, users[0], active, days)
		}
	}
	check(1, 2)
	wantErr(t, "a user who is gone", repo.MarkActive(ctx, 99), ErrNotFound)
}
