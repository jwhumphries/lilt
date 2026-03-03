# frozen_string_literal: true

require 'rails_helper'

RSpec.describe User, type: :model do
  it { is_expected.to have_many(:documents).dependent(:destroy) }
  it { is_expected.to have_many(:tags).dependent(:destroy) }
  it { is_expected.to validate_presence_of(:username) }
  it { is_expected.to validate_uniqueness_of(:username).case_insensitive }

  describe 'username format' do
    it 'rejects usernames with spaces' do
      expect(build(:user, username: 'bad name')).not_to be_valid
    end

    it 'accepts valid lowercase alphanumeric usernames' do
      expect(build(:user, username: 'good_user1')).to be_valid
    end
  end
end
