require 'rails_helper'

RSpec.describe 'Stanzas API', type: :request do
  let(:user) { create(:user) }
  let(:headers) { auth_headers(user) }
  let(:document) { create(:document, user: user) }
  let!(:stanza) { create(:stanza, document: document, position: 1) }

  describe 'POST /api/v1/documents/:document_id/stanzas' do
    it 'creates a new stanza' do
      post "/api/v1/documents/#{document.id}/stanzas", headers: headers
      expect(response).to have_http_status(:created)
      expect(response.parsed_body['stanza']['document_id']).to eq(document.id)
    end
  end

  describe 'PATCH /api/v1/documents/:document_id/stanzas/:id' do
    it 'updates the stanza title' do
      patch "/api/v1/documents/#{document.id}/stanzas/#{stanza.id}",
            params: { title: 'Chorus' }, headers: headers
      expect(response).to have_http_status(:ok)
      expect(stanza.reload.title).to eq('Chorus')
    end
  end

  describe 'DELETE /api/v1/documents/:document_id/stanzas/:id' do
    it 'deletes the stanza and its lines' do
      delete "/api/v1/documents/#{document.id}/stanzas/#{stanza.id}", headers: headers
      expect(response).to have_http_status(:ok)
      expect(Stanza.find_by(id: stanza.id)).to be_nil
    end
  end

  describe 'PATCH /api/v1/documents/:document_id/stanzas/reorder' do
    it 'reorders stanzas' do
      stanza2 = create(:stanza, document: document, position: 2)
      patch "/api/v1/documents/#{document.id}/stanzas/reorder",
            params: { ids: [stanza2.id, stanza.id] }, headers: headers
      expect(response).to have_http_status(:ok)
      expect(stanza.reload.position).to eq(2)
      expect(stanza2.reload.position).to eq(1)
    end
  end

  describe 'POST /api/v1/documents/:document_id/stanzas/:id/duplicate' do
    it 'duplicates the stanza and all its lines' do
      create(:line, stanza: stanza, content: 'Some lyrics', position: 1)
      post "/api/v1/documents/#{document.id}/stanzas/#{stanza.id}/duplicate",
           headers: headers
      expect(response).to have_http_status(:created)
      expect(document.reload.stanzas.count).to eq(2)
      expect(document.stanzas.last.lines.first.content).to eq('Some lyrics')
    end
  end
end
