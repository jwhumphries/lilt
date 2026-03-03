# frozen_string_literal: true

class CreateLines < ActiveRecord::Migration[8.1]
  def change
    create_table :lines do |t|
      t.references :stanza, null: false, foreign_key: true
      t.text :content, null: false, default: ''
      t.integer :position, null: false

      t.timestamps
    end

    add_index :lines, %i[stanza_id position]
  end
end
