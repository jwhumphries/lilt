# frozen_string_literal: true

require 'rails_helper'

RSpec.describe Tag, type: :model do
  subject { build(:tag) }

  it { is_expected.to belong_to(:user) }
  it { is_expected.to have_many(:document_tags).dependent(:destroy) }
  it { is_expected.to have_many(:documents).through(:document_tags) }
  it { is_expected.to validate_presence_of(:name) }
  it { is_expected.to validate_uniqueness_of(:name).scoped_to(:user_id).case_insensitive }
end
