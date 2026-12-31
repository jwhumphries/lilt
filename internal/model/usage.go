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

// Stats is what the admin sees about the whole site.
type Stats struct {
	Users UserTotals `json:"users"`
	// Days ends today and starts at the first day counted, at most 30 back.
	Days    []DayTotals `json:"days"`
	Storage Usage       `json:"storage"`
	Written Usage       `json:"written"`
	Signups SignupState `json:"signups"`
}

// UserTotals counts accounts: New in 30 days, Active in 7.
type UserTotals struct {
	Total  int64 `json:"total"`
	New    int64 `json:"new"`
	Active int64 `json:"active"`
}

// DayTotals is a SiteDay as the admin sees it.
type DayTotals struct {
	Day      string `json:"day"`
	Visits   int64  `json:"visits"`
	Visitors int64  `json:"visitors"`
	Signups  int64  `json:"signups"`
}

// Usage is bytes against their limit.
type Usage struct {
	Used  int64 `json:"used"`
	Limit int64 `json:"limit"`
}

// SignupState is the sign-up switch. Locked means the server's settings keep
// sign-ups closed whatever the switch says.
type SignupState struct {
	Open   bool  `json:"open"`
	Locked bool  `json:"locked"`
	Today  int64 `json:"today"`
	Limit  int64 `json:"limit"`
}

// UserUsage is how much one user uses Lilt, without anything they wrote.
type UserUsage struct {
	ID            uint      `json:"id"`
	Email         string    `json:"email"`
	EmailVerified bool      `json:"emailVerified"`
	CreatedAt     time.Time `json:"createdAt"`
	// LastActive is a UTC day, nil before the first one counted.
	LastActive *string `json:"lastActive"`
	// ActiveDays is of the last 30.
	ActiveDays int64 `json:"activeDays"`
	Documents  int64 `json:"documents"`
	Words      int64 `json:"words"`
	Bytes      int64 `json:"bytes"`
}
