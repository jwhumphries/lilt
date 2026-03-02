# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Users API', type: :request do
  let(:user) { create(:user) }
  let(:headers) { auth_headers(user) }

  describe 'GET /api/v1/users/me' do
    it 'returns the current user' do
      get '/api/v1/users/me', headers: headers
      expect(response).to have_http_status(:ok)
      json = response.parsed_body
      expect(json['email']).to eq(user.email)
      expect(json['username']).to eq(user.username)
    end

    it 'returns 401 without a token' do
      get '/api/v1/users/me'
      expect(response).to have_http_status(:unauthorized)
    end
  end

  describe 'PATCH /api/v1/users/me' do
    it 'updates display_name' do
      patch '/api/v1/users/me', params: { display_name: 'Updated Name' }, headers: headers
      expect(response).to have_http_status(:ok)
      expect(user.reload.display_name).to eq('Updated Name')
    end

    it 'updates username' do
      patch '/api/v1/users/me', params: { username: 'newhandle' }, headers: headers
      expect(response).to have_http_status(:ok)
      expect(user.reload.username).to eq('newhandle')
    end
  end

  describe 'PATCH /api/v1/users/me/password' do
    it 'changes the password with correct current_password' do
      patch '/api/v1/users/me/password',
            params: { current_password: 'password123', password: 'newpass456',
                      password_confirmation: 'newpass456' },
            headers: headers
      expect(response).to have_http_status(:ok)
    end

    it 'returns 422 with wrong current_password' do
      patch '/api/v1/users/me/password',
            params: { current_password: 'wrong', password: 'newpass456',
                      password_confirmation: 'newpass456' },
            headers: headers
      expect(response).to have_http_status(:unprocessable_content)
    end
  end

  describe 'DELETE /api/v1/users/me' do
    it 'deletes the account' do
      delete '/api/v1/users/me', headers: headers
      expect(response).to have_http_status(:ok)
      expect(User.find_by(id: user.id)).to be_nil
    end
  end
end
