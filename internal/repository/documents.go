package repository

import (
	"context"
	"errors"
	"fmt"

	"gorm.io/gorm"

	"github.com/jwhumphries/lilt/internal/lyrics"
	"github.com/jwhumphries/lilt/internal/model"
)

// NewDocument is what a document starts with. An empty ClientKey means none.
type NewDocument struct {
	Title      string
	Content    string
	Scratchpad string
	ClientKey  string
}

// DocumentText is a save of a document's text, made from Revision.
type DocumentText struct {
	Title      string
	Content    string
	Scratchpad string
	Revision   int
}

// DocumentPatch holds the details to change; nil leaves a field alone. TagIDs
// replaces the whole set.
type DocumentPatch struct {
	Description *string
	RhymeScheme *string
	TagIDs      *[]uint
}

// CreateDocument stores a document and reports whether it is new. If the user
// already has one with the same ClientKey, that one is returned unchanged.
func (r *Repo) CreateDocument(ctx context.Context, userID uint, input NewDocument) (doc model.Document, created bool, err error) {
	err = r.transaction(ctx, func(tx *gorm.DB) error {
		if input.ClientKey != "" {
			doc, err = findDocument(tx, userID, "client_key = ?", input.ClientKey)
			if !errors.Is(err, ErrNotFound) {
				return err
			}
			doc.ClientKey = &input.ClientKey
		}
		doc.UserID = userID
		doc.Title = input.Title
		doc.Content = input.Content
		doc.Scratchpad = input.Scratchpad
		doc.Revision = 1
		doc.WordCount, doc.LineCount = lyrics.Count(input.Content)
		doc.Tags = []model.Tag{}
		created = true
		return create(tx, &doc)
	})
	if err != nil {
		return model.Document{}, false, fmt.Errorf("create document: %w", err)
	}
	return doc, created, nil
}

// ListDocuments returns a user's documents without their text, newest first.
func (r *Repo) ListDocuments(ctx context.Context, userID uint) ([]model.DocumentSummary, error) {
	db := r.db.WithContext(ctx)
	docs := []model.DocumentSummary{}
	err := db.Model(&model.Document{}).
		Select("id", "created_at", "updated_at", "title", "description", "word_count", "line_count").
		Where("user_id = ?", userID).Order("updated_at DESC, id DESC").Find(&docs).Error
	if err != nil {
		return nil, fmt.Errorf("list documents: %w", err)
	}
	tags, err := documentTags(db.Where("tags.user_id = ?", userID))
	if err != nil {
		return nil, fmt.Errorf("list document tags: %w", err)
	}
	for i := range docs {
		docs[i].Tags = append([]model.Tag{}, tags[docs[i].ID]...)
	}
	return docs, nil
}

// GetDocument returns a user's document, or ErrNotFound.
func (r *Repo) GetDocument(ctx context.Context, userID, id uint) (model.Document, error) {
	doc, err := findDocument(r.db.WithContext(ctx), userID, "id = ?", id)
	if err != nil {
		return model.Document{}, fmt.Errorf("get document: %w", err)
	}
	return doc, nil
}

// SaveDocument replaces a document's text and adds one to its revision. If
// text.Revision is stale it returns the stored document with ErrConflict.
func (r *Repo) SaveDocument(ctx context.Context, userID, id uint, text DocumentText) (model.Document, error) {
	words, lines := lyrics.Count(text.Content)
	var doc model.Document
	err := r.transaction(ctx, func(tx *gorm.DB) error {
		saved := affected(tx.Model(&model.Document{}).
			Where("id = ? AND user_id = ? AND revision = ?", id, userID, text.Revision).
			Updates(map[string]any{
				"title":      text.Title,
				"content":    text.Content,
				"scratchpad": text.Scratchpad,
				"word_count": words,
				"line_count": lines,
				"revision":   gorm.Expr("revision + 1"),
			}))
		if saved != nil && !errors.Is(saved, ErrNotFound) {
			return saved
		}
		var err error
		if doc, err = findDocument(tx, userID, "id = ?", id); err != nil {
			return err
		}
		if saved != nil {
			return ErrConflict
		}
		return nil
	})
	if err != nil {
		return doc, fmt.Errorf("save document: %w", err)
	}
	return doc, nil
}

// PatchDocument changes a document's details and tags. It returns ErrNotFound
// if the document or any of the tags is not the user's.
func (r *Repo) PatchDocument(ctx context.Context, userID, id uint, patch DocumentPatch) (model.Document, error) {
	var doc model.Document
	err := r.transaction(ctx, func(tx *gorm.DB) error {
		changes := map[string]any{}
		if patch.Description != nil {
			changes["description"] = *patch.Description
		}
		if patch.RhymeScheme != nil {
			changes["rhyme_scheme"] = *patch.RhymeScheme
		}
		if patch.TagIDs != nil {
			changes["updated_at"] = now()
		}
		if len(changes) > 0 {
			if err := affected(tx.Model(&model.Document{}).
				Where("id = ? AND user_id = ?", id, userID).Updates(changes)); err != nil {
				return err
			}
		}
		if patch.TagIDs != nil {
			if err := setDocumentTags(tx, userID, id, *patch.TagIDs); err != nil {
				return err
			}
		}
		var err error
		doc, err = findDocument(tx, userID, "id = ?", id)
		return err
	})
	if err != nil {
		return model.Document{}, fmt.Errorf("patch document: %w", err)
	}
	return doc, nil
}

// DeleteDocument removes a user's document, or returns ErrNotFound.
func (r *Repo) DeleteDocument(ctx context.Context, userID, id uint) error {
	err := affected(r.db.WithContext(ctx).Where("id = ? AND user_id = ?", id, userID).Delete(&model.Document{}))
	if err != nil {
		return fmt.Errorf("delete document: %w", err)
	}
	return nil
}

// DuplicateDocument copies a document with its details and tags.
func (r *Repo) DuplicateDocument(ctx context.Context, userID, id uint) (model.Document, error) {
	var doc model.Document
	err := r.transaction(ctx, func(tx *gorm.DB) error {
		source, err := findDocument(tx, userID, "id = ?", id)
		if err != nil {
			return err
		}
		doc = model.Document{
			DocumentSummary: model.DocumentSummary{
				Title:       source.Title,
				Description: source.Description,
				WordCount:   source.WordCount,
				LineCount:   source.LineCount,
				Tags:        source.Tags,
			},
			UserID:      userID,
			RhymeScheme: source.RhymeScheme,
			Revision:    1,
			Content:     source.Content,
			Scratchpad:  source.Scratchpad,
		}
		if err := create(tx, &doc); err != nil {
			return err
		}
		tagIDs := make([]uint, len(source.Tags))
		for i, tag := range source.Tags {
			tagIDs[i] = tag.ID
		}
		return addDocumentTags(tx, doc.ID, tagIDs)
	})
	if err != nil {
		return model.Document{}, fmt.Errorf("duplicate document: %w", err)
	}
	return doc, nil
}

func findDocument(db *gorm.DB, userID uint, cond string, arg any) (model.Document, error) {
	var doc model.Document
	if err := db.Where("user_id = ?", userID).Where(cond, arg).First(&doc).Error; err != nil {
		return model.Document{}, mapError(err)
	}
	tags, err := documentTags(db.Where("document_tags.document_id = ?", doc.ID))
	if err != nil {
		return model.Document{}, err
	}
	doc.Tags = append([]model.Tag{}, tags[doc.ID]...)
	return doc, nil
}
