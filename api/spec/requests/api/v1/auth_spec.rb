# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Auth API', type: :request do
  describe 'POST /api/v1/auth/signup' do
    let(:valid_params) do
      { email: 'new@example.com', password: 'password123',
        username: 'newuser', display_name: 'New User' }
    end

    it 'creates a user and returns a JWT' do
      post '/api/v1/auth/signup', params: valid_params
      expect(response).to have_http_status(:created)
      json = response.parsed_body
      expect(json['token']).to be_present
      expect(json['user']['email']).to eq('new@example.com')
      expect(json['user']['username']).to eq('newuser')
    end

    it 'returns 422 for missing username' do
      post '/api/v1/auth/signup', params: valid_params.except(:username)
      expect(response).to have_http_status(:unprocessable_content)
    end

    it 'returns 422 for duplicate email' do
      create(:user, email: 'new@example.com')
      post '/api/v1/auth/signup', params: valid_params
      expect(response).to have_http_status(:unprocessable_content)
    end
  end

  describe 'POST /api/v1/auth/login' do
    before { create(:user, email: 'test@example.com', password: 'password123') }

    it 'returns a JWT for valid credentials' do
      post '/api/v1/auth/login', params: { email: 'test@example.com', password: 'password123' }
      expect(response).to have_http_status(:ok)
      expect(response.parsed_body['token']).to be_present
    end

    it 'returns 401 for wrong password' do
      post '/api/v1/auth/login', params: { email: 'test@example.com', password: 'wrong' }
      expect(response).to have_http_status(:unauthorized)
    end

    it 'returns 401 for unknown email' do
      post '/api/v1/auth/login', params: { email: 'nobody@example.com', password: 'password123' }
      expect(response).to have_http_status(:unauthorized)
    end
  end

  describe 'DELETE /api/v1/auth/logout' do
    let(:user) { create(:user) }

    it 'returns 200 with a valid token' do
      delete '/api/v1/auth/logout', headers: auth_headers(user)
      expect(response).to have_http_status(:ok)
    end
  end
end
