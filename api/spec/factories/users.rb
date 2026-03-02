# frozen_string_literal: true

FactoryBot.define do
  factory :user do
    email { Faker::Internet.unique.email }
    password { 'password123' }
    username { Faker::Internet.unique.username(specifier: 5..15).downcase.gsub(/[^a-z0-9_]/, '_') }
    display_name { Faker::Name.name }
  end
end
