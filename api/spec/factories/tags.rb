FactoryBot.define do
  factory :tag do
    association :user
    name { Faker::Lorem.unique.word }
    color { "##{SecureRandom.hex(3)}" }
  end
end
