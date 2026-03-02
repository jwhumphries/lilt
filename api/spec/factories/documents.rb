# frozen_string_literal: true

FactoryBot.define do
  factory :document do
    association :user
    title { Faker::Lorem.sentence(word_count: 3).chomp('.') }
  end
end
