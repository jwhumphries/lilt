# frozen_string_literal: true

class CreateDocuments < ActiveRecord::Migration[8.1]
  def change
    create_table :documents do |t|
      t.references :user, null: false, foreign_key: true
      t.string :title, null: false, default: 'Untitled'
      t.text :description
      t.string :rhyme_scheme

      t.timestamps
    end
  end
end
