class Stanza < ApplicationRecord
  belongs_to :document
  has_many :lines, -> { order(position: :asc) }, dependent: :destroy

  acts_as_list scope: :document

  validates :position, presence: true
end
