# frozen_string_literal: true

require 'rails_helper'

RSpec.describe Stanza, type: :model do
  it { is_expected.to belong_to(:document) }
  it { is_expected.to have_many(:lines).dependent(:destroy) }
end
