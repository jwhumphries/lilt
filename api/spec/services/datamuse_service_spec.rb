# frozen_string_literal: true

require 'rails_helper'

RSpec.describe DatamuseService do
  describe '.phonetics' do
    it 'returns syllable count, stress pattern, and phonemes' do
      stub_request(:get, 'https://api.datamuse.com/words')
        .with(query: { sp: 'hello', md: 'sr', max: '1' })
        .to_return(
          body: '[{"word":"hello","numSyllables":2,"tags":["pron:HH AH0 L OW1","f:28.945"]}]',
          headers: { 'Content-Type' => 'application/json' }
        )

      result = described_class.phonetics('hello')

      expect(result[:syllable_count]).to eq(2)
      expect(result[:phonemes]).to eq('HH AH0 L OW1')
      expect(result[:stress_pattern]).to eq('0 1')
    end

    it 'returns nil when the word is not found' do
      stub_request(:get, 'https://api.datamuse.com/words')
        .with(query: { sp: 'xyzxyz', md: 'sr', max: '1' })
        .to_return(body: '[]', headers: { 'Content-Type' => 'application/json' })

      expect(described_class.phonetics('xyzxyz')).to be_nil
    end

    it 'returns nil on API error' do
      stub_request(:get, /datamuse\.com/).to_raise(SocketError)

      expect(described_class.phonetics('hello')).to be_nil
    end
  end

  describe '.rhymes' do
    it 'returns a list of rhyming words' do
      stub_request(:get, 'https://api.datamuse.com/words')
        .with(query: { rel_rhy: 'cat' })
        .to_return(
          body: '[{"word":"bat"},{"word":"hat"},{"word":"mat"}]',
          headers: { 'Content-Type' => 'application/json' }
        )

      expect(described_class.rhymes('cat')).to eq(%w[bat hat mat])
    end

    it 'returns an empty array on API error' do
      stub_request(:get, /datamuse\.com/).to_raise(SocketError)

      expect(described_class.rhymes('cat')).to eq([])
    end
  end
end
