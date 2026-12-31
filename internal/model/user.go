// Package model holds the types stored in the database and sent as JSON.
package model

import "time"

// User is an account.
type User struct {
	ID              uint       `gorm:"primaryKey" json:"-"`
	CreatedAt       time.Time  `gorm:"not null" json:"-"`
	UpdatedAt       time.Time  `gorm:"not null" json:"-"`
	Email           string     `gorm:"not null;uniqueIndex" json:"-"`
	EmailVerifiedAt *time.Time `json:"-"`
	DisplayName     string     `gorm:"not null" json:"-"`
	PasswordHash    *string    `json:"-"`
	WebAuthnID      []byte     `gorm:"column:webauthn_id;not null;uniqueIndex" json:"-"`
}

// Identity links a user to an account at a sign-in provider.
type Identity struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	CreatedAt time.Time `gorm:"not null" json:"createdAt"`
	UserID    uint      `gorm:"not null;index" json:"-"`
	User      *User     `gorm:"constraint:OnDelete:CASCADE" json:"-"`
	Provider  string    `gorm:"not null;uniqueIndex:idx_identities_provider_subject,priority:1" json:"provider"`
	Subject   string    `gorm:"not null;uniqueIndex:idx_identities_provider_subject,priority:2" json:"-"`
	Email     string    `gorm:"not null" json:"email"`
}

// Passkey is a WebAuthn credential. Data is the library's Credential as JSON.
type Passkey struct {
	ID           uint       `gorm:"primaryKey" json:"id"`
	CreatedAt    time.Time  `gorm:"not null" json:"createdAt"`
	UserID       uint       `gorm:"not null;index" json:"-"`
	User         *User      `gorm:"constraint:OnDelete:CASCADE" json:"-"`
	CredentialID []byte     `gorm:"not null;uniqueIndex" json:"-"`
	Name         string     `gorm:"not null" json:"name"`
	Data         []byte     `gorm:"not null" json:"-"`
	LastUsedAt   *time.Time `json:"lastUsedAt"`
}
