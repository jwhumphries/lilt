require 'rails_helper'

RSpec.describe Word, type: :model do
  subject { Word.new(word: 'hello', cached_at: Time.current) }

  it { should validate_presence_of(:word) }
  it { should validate_uniqueness_of(:word) }

  describe 'normalization' do
    it 'downcases and strips before save' do
      word = Word.create!(word: '  Hello  ', syllable_count: 2, cached_at: Time.current)
      expect(word.word).to eq('hello')
    end
  end
end
