require 'rails_helper'

RSpec.describe Tag, type: :model do
  subject { build(:tag) }

  it { should belong_to(:user) }
  it { should have_many(:document_tags).dependent(:destroy) }
  it { should have_many(:documents).through(:document_tags) }
  it { should validate_presence_of(:name) }
  it { should validate_uniqueness_of(:name).scoped_to(:user_id) }
end
