# frozen_string_literal: true

class Line < ApplicationRecord
  belongs_to :stanza

  acts_as_list scope: :stanza_id
end
