# frozen_string_literal: true

class LineBlueprint < Blueprinter::Base
  identifier :id
  fields :content, :position, :stanza_id, :created_at, :updated_at
end
