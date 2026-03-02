require 'rails_helper'

RSpec.describe 'Lines API', type: :request do
  let(:user) { create(:user) }
  let(:headers) { auth_headers(user) }
  let(:document) { create(:document, user: user) }
  let(:stanza) { create(:stanza, document: document, position: 1) }
  let!(:line) { create(:line, stanza: stanza, content: 'Hello', position: 1) }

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
      line2 = create(:line, stanza: stanza, content: 'World', position: 2)
      patch "/api/v1/documents/#{document.id}/stanzas/#{stanza.id}/lines/reorder",
            params: { ids: [line2.id, line.id] }, headers: headers
      expect(response).to have_http_status(:ok)
      expect(line.reload.position).to eq(2)
      expect(line2.reload.position).to eq(1)
    end
  end

  describe 'PATCH /api/v1/documents/:document_id/lines/:id/move' do
    it 'moves a line to a different stanza' do
      stanza2 = create(:stanza, document: document, position: 2)
      patch "/api/v1/documents/#{document.id}/lines/#{line.id}/move",
            params: { stanza_id: stanza2.id }, headers: headers
      expect(response).to have_http_status(:ok)
      expect(line.reload.stanza_id).to eq(stanza2.id)
    end
  end
end
