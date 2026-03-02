# frozen_string_literal: true

class Word < ApplicationRecord
  validates :word, presence: true, uniqueness: { case_sensitive: false }

  before_validation { self.word = word&.downcase&.strip }
end
