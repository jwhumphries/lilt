# frozen_string_literal: true

class Word < ApplicationRecord
  validates :word, presence: true, uniqueness: true

  before_save { self.word = word&.downcase&.strip }
end
