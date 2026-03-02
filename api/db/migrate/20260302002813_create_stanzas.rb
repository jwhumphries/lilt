# frozen_string_literal: true

class CreateStanzas < ActiveRecord::Migration[8.1]
  def change
    create_table :stanzas do |t|
      t.references :document, null: false, foreign_key: true
      t.string :title
      t.integer :position, null: false

      t.timestamps
    end

    add_index :stanzas, %i[document_id position]
  end
end
