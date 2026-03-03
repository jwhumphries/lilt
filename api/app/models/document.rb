# frozen_string_literal: true

class Document < ApplicationRecord
  belongs_to :user
  has_many :stanzas, -> { order(position: :asc) }, dependent: :destroy
  has_many :document_tags, dependent: :destroy
  has_many :tags, through: :document_tags

  validates :title, presence: true
end
