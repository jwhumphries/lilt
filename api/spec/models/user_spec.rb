require 'rails_helper'

RSpec.describe User, type: :model do
  it { should have_many(:documents).dependent(:destroy) }
  it { should have_many(:tags).dependent(:destroy) }
  it { should validate_presence_of(:username) }
  it { should validate_uniqueness_of(:username).case_insensitive }

  describe 'username format' do
    it 'rejects usernames with spaces' do
      expect(build(:user, username: 'bad name')).not_to be_valid
    end

    it 'accepts valid lowercase alphanumeric usernames' do
      expect(build(:user, username: 'good_user1')).to be_valid
    end
  end
end
