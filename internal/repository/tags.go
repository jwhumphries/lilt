package repository

import (
	"context"
	"fmt"
	"slices"
	"strings"

	"gorm.io/gorm"

	"github.com/jwhumphries/lilt/internal/model"
)

// TagPatch holds the fields to change. Color is used only when SetColor is
// true, because nil clears it.
type TagPatch struct {
	Name     *string
	SetColor bool
	Color    *int
}

// ListTags returns a user's tags by name.
func (r *Repo) ListTags(ctx context.Context, userID uint) ([]model.Tag, error) {
	tags := []model.Tag{}
	if err := r.db.WithContext(ctx).Where("user_id = ?", userID).Order("lower(name), id").Find(&tags).Error; err != nil {
		return nil, fmt.Errorf("list tags: %w", err)
	}
	return tags, nil
}

// CreateTag stores a tag. It returns ErrConflict if the user has one with the
// same name in any case.
func (r *Repo) CreateTag(ctx context.Context, userID uint, name string, color *int) (model.Tag, error) {
	tag := model.Tag{UserID: userID, Name: name, Color: color}
	err := r.transaction(ctx, func(tx *gorm.DB) error {
		if err := checkTagName(tx, tag); err != nil {
			return err
		}
		if err := create(tx, &tag); err != nil {
			return err
		}
		return r.spend(tx, userID, change{newTag: true})
	})
	if err != nil {
		return model.Tag{}, fmt.Errorf("create tag: %w", err)
	}
	return tag, nil
}

// UpdateTag changes a tag's name or color.
func (r *Repo) UpdateTag(ctx context.Context, userID, id uint, patch TagPatch) (model.Tag, error) {
	var tag model.Tag
	err := r.transaction(ctx, func(tx *gorm.DB) error {
		if err := tx.Where("id = ? AND user_id = ?", id, userID).First(&tag).Error; err != nil {
			return mapError(err)
		}
		if patch.Name != nil {
			tag.Name = *patch.Name
			if err := checkTagName(tx, tag); err != nil {
				return err
			}
		}
		if patch.SetColor {
			tag.Color = patch.Color
		}
		if err := tx.Select("Name", "Color").Updates(&tag).Error; err != nil {
			return mapError(err)
		}
		return r.spend(tx, userID, change{})
	})
	if err != nil {
		return model.Tag{}, fmt.Errorf("update tag: %w", err)
	}
	return tag, nil
}

// DeleteTag removes a tag from the user and their documents.
func (r *Repo) DeleteTag(ctx context.Context, userID, id uint) error {
	err := affected(r.db.WithContext(ctx).Where("id = ? AND user_id = ?", id, userID).Delete(&model.Tag{}))
	if err != nil {
		return fmt.Errorf("delete tag: %w", err)
	}
	return nil
}

// checkTagName returns ErrConflict if another of the user's tags has the name.
// SQLite's lower, in the unique index, only knows ASCII.
func checkTagName(tx *gorm.DB, tag model.Tag) error {
	var names []string
	if err := tx.Model(&model.Tag{}).Where("user_id = ? AND id <> ?", tag.UserID, tag.ID).Pluck("name", &names).Error; err != nil {
		return err
	}
	for _, name := range names {
		if strings.EqualFold(name, tag.Name) {
			return ErrConflict
		}
	}
	return nil
}

type taggedDocument struct {
	model.Tag
	DocumentID uint
}

// documentTags returns the tags matched by scope, by document and then name.
func documentTags(scope *gorm.DB) (map[uint][]model.Tag, error) {
	var rows []taggedDocument
	err := scope.Table("tags").Select("tags.*, document_tags.document_id").
		Joins("JOIN document_tags ON document_tags.tag_id = tags.id").
		Order("lower(tags.name), tags.id").Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	tags := map[uint][]model.Tag{}
	for _, row := range rows {
		tags[row.DocumentID] = append(tags[row.DocumentID], row.Tag)
	}
	return tags, nil
}

func setDocumentTags(tx *gorm.DB, userID, documentID uint, tagIDs []uint) error {
	tagIDs = slices.Compact(slices.Sorted(slices.Values(tagIDs)))
	var owned []uint
	if err := tx.Model(&model.Tag{}).Where("user_id = ?", userID).Pluck("id", &owned).Error; err != nil {
		return err
	}
	for _, id := range tagIDs {
		if !slices.Contains(owned, id) {
			return ErrNotFound
		}
	}
	if err := tx.Where("document_id = ?", documentID).Delete(&model.DocumentTag{}).Error; err != nil {
		return err
	}
	return addDocumentTags(tx, documentID, tagIDs)
}

func addDocumentTags(tx *gorm.DB, documentID uint, tagIDs []uint) error {
	if len(tagIDs) == 0 {
		return nil
	}
	rows := make([]model.DocumentTag, len(tagIDs))
	for i, tagID := range tagIDs {
		rows[i] = model.DocumentTag{DocumentID: documentID, TagID: tagID}
	}
	return create(tx, &rows)
}
