# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Lines API', type: :request do
  let(:user) { create(:user) }
  let(:headers) { auth_headers(user) }
  let(:document) { create(:document, user: user) }
  let(:stanza) { create(:stanza, document: document) }
  let!(:line) { create(:line, stanza: stanza, content: 'Hello') }

  describe 'POST /api/v1/documents/:document_id/stanzas/:stanza_id/lines' do
    it 'creates a new line' do
      post "/api/v1/documents/#{document.id}/stanzas/#{stanza.id}/lines",
           params: { content: 'New line' }, headers: headers
      expect(response).to have_http_status(:created)
      expect(response.parsed_body['line']['content']).to eq('New line')
    end
  end

  describe 'PATCH /api/v1/documents/:document_id/stanzas/:stanza_id/lines/:id' do
    it 'updates the line content' do
      patch "/api/v1/documents/#{document.id}/stanzas/#{stanza.id}/lines/#{line.id}",
            params: { content: 'Updated' }, headers: headers
      expect(response).to have_http_status(:ok)
      expect(line.reload.content).to eq('Updated')
    end
  end

  describe 'DELETE /api/v1/documents/:document_id/stanzas/:stanza_id/lines/:id' do
    it 'deletes the line' do
      delete "/api/v1/documents/#{document.id}/stanzas/#{stanza.id}/lines/#{line.id}",
             headers: headers
      expect(response).to have_http_status(:ok)
      expect(Line.find_by(id: line.id)).to be_nil
    end
  end

  describe 'PATCH /api/v1/documents/:document_id/stanzas/:stanza_id/lines/reorder' do
    it 'reorders lines within a stanza' do
      line2 = create(:line, stanza: stanza, content: 'World')
      patch "/api/v1/documents/#{document.id}/stanzas/#{stanza.id}/lines/reorder",
            params: { ids: [line2.id, line.id] }, headers: headers
      expect(response).to have_http_status(:ok)
      expect(line.reload.position).to eq(2)
      expect(line2.reload.position).to eq(1)
    end

    it 'returns 422 when ids param is missing' do
      patch "/api/v1/documents/#{document.id}/stanzas/#{stanza.id}/lines/reorder",
            headers: headers
      expect(response).to have_http_status(:unprocessable_content)
    end
  end

  describe 'PATCH /api/v1/documents/:document_id/lines/:id/move' do
    it 'moves a line to a different stanza' do
      stanza2 = create(:stanza, document: document)
      patch "/api/v1/documents/#{document.id}/lines/#{line.id}/move",
            params: { stanza_id: stanza2.id }, headers: headers
      expect(response).to have_http_status(:ok)
      expect(line.reload.stanza_id).to eq(stanza2.id)
    end
  end

  describe 'authorization' do
    let(:other_user) { create(:user) }
    let(:other_headers) { auth_headers(other_user) }

    it 'returns 404 when updating another user\'s line' do
      patch "/api/v1/documents/#{document.id}/stanzas/#{stanza.id}/lines/#{line.id}",
            params: { content: 'Hacked' }, headers: other_headers
      expect(response).to have_http_status(:not_found)
    end

    it 'returns 404 when deleting another user\'s line' do
      delete "/api/v1/documents/#{document.id}/stanzas/#{stanza.id}/lines/#{line.id}",
             headers: other_headers
      expect(response).to have_http_status(:not_found)
    end
  end
end
