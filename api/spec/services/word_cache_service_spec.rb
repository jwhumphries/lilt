# frozen_string_literal: true

require 'rails_helper'

RSpec.describe WordCacheService do
  describe '.fetch' do
    context 'with a fresh cache entry' do
      let!(:cached_word) do
        create(:word, word: 'hello', syllable_count: 2, stress_pattern: '0 1',
                      phonemes: 'HH AH0 L OW1', cached_at: 1.day.ago)
      end

      it 'returns cached data without calling Datamuse' do
        expect(DatamuseService).not_to receive(:phonetics)

        result = described_class.fetch(['hello'])

        expect(result['hello'][:syllable_count]).to eq(2)
        expect(result['hello'][:phonemes]).to eq('HH AH0 L OW1')
      end
    end

    context 'with a cache miss' do
      it 'calls Datamuse, stores the result, and returns the data' do
        allow(DatamuseService).to receive(:phonetics).with('world').and_return(
          { syllable_count: 1, stress_pattern: '1', phonemes: 'W ER1 L D' }
        )

        result = described_class.fetch(['world'])

        expect(result['world'][:syllable_count]).to eq(1)
        expect(Word.find_by(word: 'world')).to be_present
      end

      it 'omits words not found in Datamuse' do
        allow(DatamuseService).to receive(:phonetics).with('xyzxyz').and_return(nil)

        result = described_class.fetch(['xyzxyz'])

        expect(result).not_to have_key('xyzxyz')
      end
    end

    context 'with a stale cache entry' do
      let!(:stale_word) do
        create(:word, word: 'stale', syllable_count: 1, cached_at: 31.days.ago)
      end

      it 'refreshes from Datamuse and updates the cache' do
        allow(DatamuseService).to receive(:phonetics).with('stale').and_return(
          { syllable_count: 2, stress_pattern: '0 1', phonemes: 'S T EY1 L' }
        )

        result = described_class.fetch(['stale'])

        expect(result['stale'][:syllable_count]).to eq(2)
        expect(stale_word.reload.syllable_count).to eq(2)
      end
    end

    context 'with mixed hit/miss' do
      let!(:cached_word) { create(:word, word: 'hi', syllable_count: 1, cached_at: Time.current) }

      it 'returns data for all found words' do
        allow(DatamuseService).to receive(:phonetics).with('there').and_return(
          { syllable_count: 1, stress_pattern: '1', phonemes: 'DH EH1 R' }
        )

        result = described_class.fetch(%w[hi there])

        expect(result.keys).to contain_exactly('hi', 'there')
      end
    end
  end
end
