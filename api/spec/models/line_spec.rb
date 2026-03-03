# frozen_string_literal: true

require 'rails_helper'

RSpec.describe Line, type: :model do
  it { is_expected.to belong_to(:stanza) }
end
