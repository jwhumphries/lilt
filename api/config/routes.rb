Rails.application.routes.draw do
  devise_for :users,
             controllers: { omniauth_callbacks: 'api/v1/auth' },
             skip: %i[sessions registrations passwords confirmations unlocks]

  get 'up' => 'rails/health#show', as: :rails_health_check

  namespace :api do
    namespace :v1 do
      # Auth
      post   'auth/signup',  to: 'auth#signup'
      post   'auth/login',   to: 'auth#login'
      delete 'auth/logout',  to: 'auth#logout'

      # Users
      get    'users/me',          to: 'users#me'
      patch  'users/me',          to: 'users#update'
      patch  'users/me/password', to: 'users#update_password'
      delete 'users/me',          to: 'users#destroy'

      # Documents, Stanzas, Lines, Tags (added in upcoming steps)
    end
  end
end
