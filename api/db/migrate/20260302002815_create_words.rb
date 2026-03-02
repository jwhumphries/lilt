# frozen_string_literal: true

class CreateWords < ActiveRecord::Migration[8.1]
  def change
    create_table :words do |t|
      t.string :word, null: false
      t.integer :syllable_count
      t.string :stress_pattern
      t.string :phonemes
      t.datetime :cached_at

      t.timestamps
    end

    add_index :words, :word, unique: true
  end
end
