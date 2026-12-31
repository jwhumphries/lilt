package repository

import (
	"context"
	"fmt"
	"time"

	"gorm.io/gorm"

	"github.com/jwhumphries/lilt/internal/model"
)

const (
	statsDays  = 30
	activeDays = 7
)

// Today is the UTC day that things are counted under now.
func Today() string {
	return today()
}

// AddVisits adds to a day's visits, and to its visitors those by a browser not
// seen before on that day.
func (r *Repo) AddVisits(ctx context.Context, day string, visits, visitors int64) error {
	if err := addToSiteDay(r.db.WithContext(ctx), model.SiteDay{Day: day, Visits: visits, Visitors: visitors}); err != nil {
		return fmt.Errorf("add visits: %w", err)
	}
	return nil
}

// MarkActive notes that a user was here today.
func (r *Repo) MarkActive(ctx context.Context, userID uint) error {
	err := r.db.WithContext(ctx).Exec("INSERT INTO user_days (created_at, user_id, day) VALUES (?, ?, ?) ON CONFLICT (user_id, day) DO NOTHING",
		now(), userID, today()).Error
	if err != nil {
		return fmt.Errorf("mark active: %w", mapError(err))
	}
	return nil
}

// Stats returns the numbers for the whole site.
func (r *Repo) Stats(ctx context.Context) (model.Stats, error) {
	stats := model.Stats{
		Storage: model.Usage{Limit: r.Limits.DatabaseBytes},
		Written: model.Usage{Limit: r.Limits.DayBytes},
		Signups: model.SignupState{Limit: r.Limits.DaySignups},
	}
	err := r.transaction(ctx, func(tx *gorm.DB) error {
		var err error
		if stats.Storage.Used, err = databaseBytes(tx); err != nil {
			return err
		}
		if stats.Signups.Open, err = signupsOpen(tx); err != nil {
			return err
		}
		if err := tx.Raw(`SELECT (SELECT COUNT(*) FROM users) AS total,
			(SELECT COUNT(*) FROM users WHERE created_at >= ?) AS new,
			(SELECT COUNT(DISTINCT user_id) FROM user_days WHERE day >= ?) AS active`,
			now().AddDate(0, 0, -statsDays), daysAgo(activeDays-1)).Scan(&stats.Users).Error; err != nil {
			return err
		}
		var first *string
		if err := tx.Raw("SELECT MIN(day) FROM site_days").Scan(&first).Error; err != nil {
			return err
		}
		var counted []model.SiteDay
		if err := tx.Where("day >= ?", daysAgo(statsDays-1)).Find(&counted).Error; err != nil {
			return err
		}
		stats.Days = allDays(first, counted)
		for _, day := range counted {
			if day.Day == today() {
				stats.Written.Used, stats.Signups.Today = day.Bytes, day.Signups
			}
		}
		return nil
	})
	if err != nil {
		return model.Stats{}, fmt.Errorf("get stats: %w", err)
	}
	return stats, nil
}

// allDays fills in the days since first on which nothing happened.
func allDays(first *string, counted []model.SiteDay) []model.DayTotals {
	totals := map[string]model.DayTotals{}
	for _, day := range counted {
		totals[day.Day] = model.DayTotals{Day: day.Day, Visits: day.Visits, Visitors: day.Visitors, Signups: day.Signups}
	}
	days := []model.DayTotals{}
	at := now()
	for back := statsDays - 1; back >= 0; back-- {
		day := at.Add(-time.Duration(back) * 24 * time.Hour).Format(dayFormat)
		if back > 0 && (first == nil || day < *first) {
			continue
		}
		total := totals[day]
		total.Day = day
		days = append(days, total)
	}
	return days
}

// UserUsage returns every user's numbers, the last active first.
func (r *Repo) UserUsage(ctx context.Context) ([]model.UserUsage, error) {
	users := []model.UserUsage{}
	err := r.db.WithContext(ctx).Raw(`SELECT users.id, users.email, users.created_at,
		users.email_verified_at IS NOT NULL AS email_verified,
		(SELECT MAX(day) FROM user_days WHERE user_id = users.id) AS last_active,
		(SELECT COUNT(*) FROM user_days WHERE user_id = users.id AND day >= ?) AS active_days,
		COALESCE(written.documents, 0) AS documents, COALESCE(written.words, 0) AS words, COALESCE(written.bytes, 0) AS bytes
		FROM users LEFT JOIN (SELECT user_id, COUNT(*) AS documents, SUM(word_count) AS words, SUM(size) AS bytes
			FROM documents GROUP BY user_id) AS written ON written.user_id = users.id
		ORDER BY last_active DESC NULLS LAST, users.id DESC`, daysAgo(statsDays-1)).Scan(&users).Error
	if err != nil {
		return nil, fmt.Errorf("get user usage: %w", err)
	}
	return users, nil
}
