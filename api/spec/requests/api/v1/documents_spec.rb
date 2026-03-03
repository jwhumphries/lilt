# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Documents API', type: :request do
  let(:user) { create(:user) }
  let(:headers) { auth_headers(user) }
  let!(:document) { create(:document, user: user) }

  describe 'GET /api/v1/documents' do
    it 'returns all documents for the current user' do
      create(:document) # other user's document
      get '/api/v1/documents', headers: headers
      expect(response).to have_http_status(:ok)
      expect(response.parsed_body['documents'].length).to eq(1)
    end

    it 'returns 401 without a token' do
      get '/api/v1/documents'
      expect(response).to have_http_status(:unauthorized)
    end
  end

  describe 'POST /api/v1/documents' do
    it 'creates a new document' do
      post '/api/v1/documents', params: { title: 'My Poem' }, headers: headers
      expect(response).to have_http_status(:created)
      expect(response.parsed_body['document']['title']).to eq('My Poem')
    end

    it 'returns 422 when title is blank' do
      post '/api/v1/documents', params: { title: '' }, headers: headers
      expect(response).to have_http_status(:unprocessable_content)
    end
  end

  describe 'GET /api/v1/documents/:id' do
    it 'returns the full document with stanzas and lines' do
      stanza = create(:stanza, document: document)
      create(:line, stanza: stanza, content: 'Hello world')
      get "/api/v1/documents/#{document.id}", headers: headers
      expect(response).to have_http_status(:ok)
      body = response.parsed_body
      expect(body['document']['stanzas'].length).to eq(1)
      expect(body['document']['stanzas'][0]['lines'].length).to eq(1)
    end

    it 'returns 404 for another user\'s document' do
      other_doc = create(:document)
      get "/api/v1/documents/#{other_doc.id}", headers: headers
      expect(response).to have_http_status(:not_found)
    end
  end

  describe 'PATCH /api/v1/documents/:id' do
    it 'updates the document title' do
      patch "/api/v1/documents/#{document.id}", params: { title: 'Updated' }, headers: headers
      expect(response).to have_http_status(:ok)
      expect(document.reload.title).to eq('Updated')
    end
  end

  describe 'DELETE /api/v1/documents/:id' do
    it 'deletes the document' do
      delete "/api/v1/documents/#{document.id}", headers: headers
      expect(response).to have_http_status(:ok)
      expect(Document.find_by(id: document.id)).to be_nil
    end
  end
end
