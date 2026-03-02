require 'rails_helper'

RSpec.describe Line, type: :model do
  it { should belong_to(:stanza) }
end
