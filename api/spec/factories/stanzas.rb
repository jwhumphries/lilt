# frozen_string_literal: true

FactoryBot.define do
  factory :stanza do
    association :document
  end
end
