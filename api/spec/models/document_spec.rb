require 'rails_helper'

RSpec.describe Document, type: :model do
  it { should belong_to(:user) }
  it { should have_many(:stanzas).dependent(:destroy) }
  it { should have_many(:document_tags).dependent(:destroy) }
  it { should have_many(:tags).through(:document_tags) }
  it { should validate_presence_of(:title) }
end
