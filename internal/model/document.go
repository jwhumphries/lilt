package model

import "time"

// DocumentSummary is a document as it appears in a list, without its text.
type DocumentSummary struct {
	ID          uint      `gorm:"primaryKey" json:"id"`
	CreatedAt   time.Time `gorm:"not null" json:"createdAt"`
	UpdatedAt   time.Time `gorm:"not null" json:"updatedAt"`
	Title       string    `gorm:"not null;default:''" json:"title"`
	Description string    `gorm:"not null;default:''" json:"description"`
	WordCount   int       `gorm:"not null;default:0" json:"wordCount"`
	LineCount   int       `gorm:"not null;default:0" json:"lineCount"`
	Tags        []Tag     `gorm:"-" json:"tags"`
}

// Document is a lyric or poem. The long columns come last so SQLite can list
// documents without reading them.
type Document struct {
	DocumentSummary
	UserID      uint   `gorm:"not null" json:"-"`
	User        *User  `gorm:"constraint:OnDelete:CASCADE" json:"-"`
	RhymeScheme string `gorm:"not null;default:''" json:"rhymeScheme"`
	Revision    int    `gorm:"not null;default:1" json:"revision"`
	// Size is the bytes of title, content, scratchpad and description.
	Size       int64   `gorm:"not null;default:0" json:"-"`
	ClientKey  *string `json:"-"`
	Content    string  `gorm:"not null;default:''" json:"content"`
	Scratchpad string  `gorm:"not null;default:''" json:"scratchpad"`
}

// Tag labels a user's documents. Color is a rhyme colour, 1 to 6.
type Tag struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	CreatedAt time.Time `gorm:"not null" json:"-"`
	UserID    uint      `gorm:"not null" json:"-"`
	User      *User     `gorm:"constraint:OnDelete:CASCADE" json:"-"`
	Name      string    `gorm:"not null" json:"name"`
	Color     *int      `json:"color"`
}

// DocumentTag puts a tag on a document.
type DocumentTag struct {
	DocumentID uint      `gorm:"primaryKey;autoIncrement:false;not null" json:"-"`
	Document   *Document `gorm:"constraint:OnDelete:CASCADE" json:"-"`
	TagID      uint      `gorm:"primaryKey;autoIncrement:false;not null;index" json:"-"`
	Tag        *Tag      `gorm:"constraint:OnDelete:CASCADE" json:"-"`
	CreatedAt  time.Time `gorm:"not null" json:"-"`
}
