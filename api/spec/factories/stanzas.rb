FactoryBot.define do
  factory :stanza do
    association :document
    position { 1 }
  end
end
