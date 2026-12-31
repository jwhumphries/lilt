package model

import "time"

// Session is a signed-in browser.
type Session struct {
	ID        uint      `gorm:"primaryKey" json:"-"`
	CreatedAt time.Time `gorm:"not null" json:"-"`
	TokenHash string    `gorm:"not null;uniqueIndex" json:"-"`
	UserID    uint      `gorm:"not null;index" json:"-"`
	User      *User     `gorm:"constraint:OnDelete:CASCADE" json:"-"`
	ExpiresAt time.Time `gorm:"not null;index" json:"-"`
}

// EmailPurpose says what an emailed link does.
type EmailPurpose string

// Purposes of an emailed link.
const (
	PurposeVerify EmailPurpose = "verify"
	PurposeReset  EmailPurpose = "reset"
)

// EmailToken is a single-use link sent to Email.
type EmailToken struct {
	ID        uint         `gorm:"primaryKey" json:"-"`
	CreatedAt time.Time    `gorm:"not null" json:"-"`
	TokenHash string       `gorm:"not null;uniqueIndex" json:"-"`
	UserID    uint         `gorm:"not null;index" json:"-"`
	User      *User        `gorm:"constraint:OnDelete:CASCADE" json:"-"`
	Purpose   EmailPurpose `gorm:"not null" json:"-"`
	Email     string       `gorm:"not null" json:"-"`
	ExpiresAt time.Time    `gorm:"not null" json:"-"`
	UsedAt    *time.Time   `json:"-"`
}

// Ceremony is the server's half of a passkey exchange. UserID is nil when
// signing in.
type Ceremony struct {
	ID        uint      `gorm:"primaryKey" json:"-"`
	CreatedAt time.Time `gorm:"not null" json:"-"`
	TokenHash string    `gorm:"not null;uniqueIndex" json:"-"`
	UserID    *uint     `gorm:"index" json:"-"`
	User      *User     `gorm:"constraint:OnDelete:CASCADE" json:"-"`
	Data      []byte    `gorm:"not null" json:"-"`
	ExpiresAt time.Time `gorm:"not null;index" json:"-"`
}
