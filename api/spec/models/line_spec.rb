require 'rails_helper'

RSpec.describe Line, type: :model do
  it { should belong_to(:stanza) }
  it { should validate_presence_of(:position) }
end
