class Line < ApplicationRecord
  belongs_to :stanza

  acts_as_list scope: :stanza

  validates :position, presence: true
end
