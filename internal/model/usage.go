package model

import "time"

// SiteDay is what happened on Lilt in one UTC day, such as 2026-12-31.
type SiteDay struct {
	ID        uint      `gorm:"primaryKey"`
	CreatedAt time.Time `gorm:"not null"`
	Day       string    `gorm:"not null;uniqueIndex"`
	Visits    int64     `gorm:"not null;default:0"`
	Visitors  int64     `gorm:"not null;default:0"`
	Signups   int64     `gorm:"not null;default:0"`
	Bytes     int64     `gorm:"not null;default:0"`
}

// UserDay is a UTC day on which a user was active. Bytes is what they wrote.
type UserDay struct {
	ID        uint      `gorm:"primaryKey"`
	CreatedAt time.Time `gorm:"not null"`
	UserID    uint      `gorm:"not null;uniqueIndex:idx_user_days_user_day,priority:1"`
	User      *User     `gorm:"constraint:OnDelete:CASCADE"`
	Day       string    `gorm:"not null;uniqueIndex:idx_user_days_user_day,priority:2"`
	Saves     int64     `gorm:"not null;default:0"`
	Bytes     int64     `gorm:"not null;default:0"`
}

// Setting is something the admin can change while Lilt runs.
type Setting struct {
	ID        uint      `gorm:"primaryKey"`
	CreatedAt time.Time `gorm:"not null"`
	Name      string    `gorm:"not null;uniqueIndex"`
	Value     string    `gorm:"not null"`
}
