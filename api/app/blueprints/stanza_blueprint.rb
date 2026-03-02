# frozen_string_literal: true

class StanzaBlueprint < Blueprinter::Base
  identifier :id
  fields :title, :position, :document_id, :created_at, :updated_at

  association :lines, blueprint: LineBlueprint
end
