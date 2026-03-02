# frozen_string_literal: true

FactoryBot.define do
  factory :tag do
    association :user
    sequence(:name) { |n| "tag_#{n}" }
    color { "##{SecureRandom.hex(3)}" }
  end
end
