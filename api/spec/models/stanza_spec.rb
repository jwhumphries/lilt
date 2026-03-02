require 'rails_helper'

RSpec.describe Stanza, type: :model do
  it { should belong_to(:document) }
  it { should have_many(:lines).dependent(:destroy) }
  it { should validate_presence_of(:position) }
end
