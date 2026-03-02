# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Stanzas API', type: :request do
  let(:user) { create(:user) }
  let(:headers) { auth_headers(user) }
  let(:document) { create(:document, user: user) }
  let!(:stanza) { create(:stanza, document: document) }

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
      stanza2 = create(:stanza, document: document)
      patch "/api/v1/documents/#{document.id}/stanzas/reorder",
            params: { ids: [stanza2.id, stanza.id] }, headers: headers
      expect(response).to have_http_status(:ok)
      expect(stanza.reload.position).to eq(2)
      expect(stanza2.reload.position).to eq(1)
    end

    it 'returns 422 when ids param is missing' do
      patch "/api/v1/documents/#{document.id}/stanzas/reorder", headers: headers
      expect(response).to have_http_status(:unprocessable_content)
    end
  end

  describe 'POST /api/v1/documents/:document_id/stanzas/:id/duplicate' do
    it 'duplicates the stanza and all its lines' do
      create(:line, stanza: stanza, content: 'Some lyrics')
      post "/api/v1/documents/#{document.id}/stanzas/#{stanza.id}/duplicate",
           headers: headers
      expect(response).to have_http_status(:created)
      expect(document.reload.stanzas.count).to eq(2)
      expect(document.stanzas.order(:position).last.lines.first.content).to eq('Some lyrics')
    end
  end

  describe 'authorization' do
    let(:other_user) { create(:user) }
    let(:other_headers) { auth_headers(other_user) }

    it 'returns 404 when accessing another user\'s document stanzas' do
      patch "/api/v1/documents/#{document.id}/stanzas/#{stanza.id}",
            params: { title: 'Hacked' }, headers: other_headers
      expect(response).to have_http_status(:not_found)
    end

    it 'returns 404 when deleting another user\'s stanza' do
      delete "/api/v1/documents/#{document.id}/stanzas/#{stanza.id}",
             headers: other_headers
      expect(response).to have_http_status(:not_found)
    end
  end
end
