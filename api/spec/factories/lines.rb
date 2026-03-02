# frozen_string_literal: true

FactoryBot.define do
  factory :line do
    association :stanza
    content { Faker::Lorem.sentence }
  end
end
