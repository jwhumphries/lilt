# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Tags API', type: :request do
  let(:user) { create(:user) }
  let(:headers) { auth_headers(user) }
  let!(:tag) { create(:tag, user: user, name: 'draft') }
  let(:document) { create(:document, user: user) }

  describe 'GET /api/v1/tags' do
    it 'returns all tags for the current user' do
      create(:tag) # other user's tag
      get '/api/v1/tags', headers: headers
      expect(response).to have_http_status(:ok)
      expect(response.parsed_body['tags'].length).to eq(1)
    end
  end

  describe 'POST /api/v1/tags' do
    it 'creates a new tag' do
      post '/api/v1/tags', params: { name: 'verse', color: '#ff0000' }, headers: headers
      expect(response).to have_http_status(:created)
      expect(response.parsed_body['tag']['name']).to eq('verse')
    end
  end

  describe 'PATCH /api/v1/tags/:id' do
    it 'updates the tag name' do
      patch "/api/v1/tags/#{tag.id}", params: { name: 'published' }, headers: headers
      expect(response).to have_http_status(:ok)
      expect(tag.reload.name).to eq('published')
    end
  end

  describe 'DELETE /api/v1/tags/:id' do
    it 'deletes the tag' do
      delete "/api/v1/tags/#{tag.id}", headers: headers
      expect(response).to have_http_status(:ok)
      expect(Tag.find_by(id: tag.id)).to be_nil
    end
  end

  describe 'POST /api/v1/documents/:document_id/tags' do
    it 'applies a tag to a document' do
      post "/api/v1/documents/#{document.id}/tags",
           params: { tag_id: tag.id }, headers: headers
      expect(response).to have_http_status(:created)
      expect(document.reload.tags).to include(tag)
    end
  end

  describe 'DELETE /api/v1/documents/:document_id/tags/:tag_id' do
    it 'removes a tag from a document' do
      document.tags << tag
      delete "/api/v1/documents/#{document.id}/tags/#{tag.id}", headers: headers
      expect(response).to have_http_status(:ok)
      expect(document.reload.tags).not_to include(tag)
    end
  end
end
