# frozen_string_literal: true

Rails.application.routes.draw do
  devise_for :users,
             controllers: { omniauth_callbacks: 'api/v1/auth' },
             skip: %i[sessions registrations passwords confirmations unlocks]

  get 'up' => 'rails/health#show', as: :rails_health_check

  namespace :api do
    namespace :v1 do
      # Auth
      post   'auth/signup',   to: 'auth#signup'
      post   'auth/login',    to: 'auth#login'
      delete 'auth/logout',   to: 'auth#logout'
      post   'auth/refresh',  to: 'auth#refresh'
      post   'auth/exchange', to: 'auth#exchange'

      # Users
      get    'users/me',          to: 'users#me'
      patch  'users/me',          to: 'users#update'
      patch  'users/me/password', to: 'users#update_password'
      delete 'users/me',          to: 'users#destroy'

      # Tags
      resources :tags, only: %i[index create update destroy]

      # Analysis
      post 'analyze/words',  to: 'analyze#words'
      get 'analyze/rhymes', to: 'analyze#rhymes'

      # Documents (with nested stanzas, lines, tags)
      resources :documents do
        resources :tags, only: %i[create destroy], controller: 'document_tags'

        resources :stanzas, only: %i[create update destroy] do
          collection { patch :reorder }
          member     { post  :duplicate }

          resources :lines, only: %i[create update destroy] do
            collection { patch :reorder }
          end
        end

        resources :lines, only: [] do
          member { patch :move }
        end
      end
    end
  end
end
