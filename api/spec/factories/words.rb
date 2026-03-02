# frozen_string_literal: true

FactoryBot.define do
  factory :word do
    sequence(:word) { |n| "word#{n}" }
    syllable_count { 1 }
    stress_pattern { '1' }
    phonemes { 'W ER1 D' }
    cached_at { Time.current }
  end
end
