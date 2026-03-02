# frozen_string_literal: true

class Tag < ApplicationRecord
  belongs_to :user
  has_many :document_tags, dependent: :destroy
  has_many :documents, through: :document_tags

  validates :name, presence: true, uniqueness: { scope: :user_id, case_sensitive: false }
end
