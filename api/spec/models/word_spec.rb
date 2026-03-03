# frozen_string_literal: true

require 'rails_helper'

RSpec.describe Word, type: :model do
  subject { described_class.new(word: 'hello', cached_at: Time.current) }

  it { is_expected.to validate_presence_of(:word) }
  it { is_expected.to validate_uniqueness_of(:word).case_insensitive }

  describe 'normalization' do
    it 'downcases and strips before save' do
      word = described_class.create!(word: '  Hello  ', syllable_count: 2, cached_at: Time.current)
      expect(word.word).to eq('hello')
    end
  end
end
