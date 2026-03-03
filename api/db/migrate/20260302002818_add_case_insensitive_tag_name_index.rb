# frozen_string_literal: true

class AddCaseInsensitiveTagNameIndex < ActiveRecord::Migration[8.1]
  def up
    remove_index :tags, name: 'index_tags_on_user_id_and_name'
    execute <<~SQL.squish
      CREATE UNIQUE INDEX index_tags_on_user_id_and_lower_name
        ON tags (user_id, lower(name));
    SQL
  end

  def down
    execute 'DROP INDEX index_tags_on_user_id_and_lower_name'
    add_index :tags, %i[user_id name], unique: true
  end
end
