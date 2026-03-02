FactoryBot.define do
  factory :line do
    association :stanza
    content { Faker::Lorem.sentence }
    position { 1 }
  end
end
