# frozen_string_literal: true

# This file should ensure the existence of records required to run the application in every environment (production,
# development, test). The code here should be idempotent so that it can be executed at any point in every environment.
# The data can then be loaded with the bin/rails db:seed command (or created alongside the database with db:setup).

user = User.find_or_initialize_by(email: 'test@test.com')
unless user.persisted?
  user.assign_attributes(
    username: 'testuser',
    display_name: 'Test User',
    password: 'password123',
    password_confirmation: 'password123'
  )
  user.save!
  Rails.logger.debug 'Created seed user: test@test.com / password123'
end
