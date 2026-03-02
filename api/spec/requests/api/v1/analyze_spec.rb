require 'rails_helper'

RSpec.describe 'Analyze API', type: :request do
  let(:user) { create(:user) }
  let(:headers) { auth_headers(user) }

  describe 'GET /api/v1/analyze/words' do
    it 'returns phonetic data from cache' do
      create(:word, word: 'hello', syllable_count: 2, stress_pattern: '0 1',
                    phonemes: 'HH AH0 L OW1', cached_at: Time.current)

      get '/api/v1/analyze/words', params: { words: 'hello' }, headers: headers

      expect(response).to have_http_status(:ok)
      data = response.parsed_body.dig('words', 'hello')
      expect(data['syllable_count']).to eq(2)
      expect(data['phonemes']).to eq('HH AH0 L OW1')
    end

    it 'fetches from Datamuse on cache miss' do
      allow(DatamuseService).to receive(:phonetics).with('new').and_return(
        { syllable_count: 1, stress_pattern: '1', phonemes: 'N UW1' }
      )

      get '/api/v1/analyze/words', params: { words: 'new' }, headers: headers

      expect(response).to have_http_status(:ok)
      expect(response.parsed_body.dig('words', 'new', 'syllable_count')).to eq(1)
    end

    it 'handles multiple words in one request' do
      create(:word, word: 'a', syllable_count: 1, cached_at: Time.current)
      allow(DatamuseService).to receive(:phonetics).with('b').and_return(
        { syllable_count: 1, stress_pattern: '1', phonemes: 'B IY1' }
      )

      get '/api/v1/analyze/words', params: { words: 'a,b' }, headers: headers

      expect(response).to have_http_status(:ok)
      expect(response.parsed_body['words'].keys).to contain_exactly('a', 'b')
    end

    it 'returns 401 without a token' do
      get '/api/v1/analyze/words', params: { words: 'hello' }
      expect(response).to have_http_status(:unauthorized)
    end
  end

  describe 'GET /api/v1/analyze/rhymes' do
    it 'returns rhyming words from Datamuse' do
      allow(DatamuseService).to receive(:rhymes).with('cat').and_return(%w[bat hat mat])

      get '/api/v1/analyze/rhymes', params: { word: 'cat' }, headers: headers

      expect(response).to have_http_status(:ok)
      expect(response.parsed_body['rhymes']).to include('bat', 'hat')
    end

    it 'returns empty array for blank word' do
      get '/api/v1/analyze/rhymes', params: { word: '' }, headers: headers

      expect(response).to have_http_status(:ok)
      expect(response.parsed_body['rhymes']).to eq([])
    end

    it 'returns 401 without a token' do
      get '/api/v1/analyze/rhymes', params: { word: 'cat' }
      expect(response).to have_http_status(:unauthorized)
    end
  end
end
