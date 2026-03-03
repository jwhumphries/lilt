# frozen_string_literal: true

require 'rails_helper'

RSpec.describe Document, type: :model do
  it { is_expected.to belong_to(:user) }
  it { is_expected.to have_many(:stanzas).dependent(:destroy) }
  it { is_expected.to have_many(:document_tags).dependent(:destroy) }
  it { is_expected.to have_many(:tags).through(:document_tags) }
  it { is_expected.to validate_presence_of(:title) }
end
