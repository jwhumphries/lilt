# frozen_string_literal: true

class DocumentBlueprint < Blueprinter::Base
  identifier :id
  fields :title, :description, :rhyme_scheme, :created_at, :updated_at

  association :tags, blueprint: TagBlueprint

  view :list do
    field :word_count do |doc|
      doc.stanzas.sum { |s| s.lines.sum { |l| l.content.split.length } }
    end

    field :line_count do |doc|
      doc.stanzas.sum { |s| s.lines.length }
    end
  end

  view :full do
    association :stanzas, blueprint: StanzaBlueprint
  end
end
