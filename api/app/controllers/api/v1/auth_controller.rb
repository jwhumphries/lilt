module Api
  module V1
    class AuthController < ApplicationController
      skip_before_action :authenticate_request!, only: %i[signup login omniauth_callback]

      def signup
        user = User.new(signup_params)
        if user.save
          token = JsonWebToken.encode(user_id: user.id)
          render json: { token: token, user: user_json(user) }, status: :created
        else
          render json: { errors: user.errors.full_messages }, status: :unprocessable_content
        end
      end

      def login
        user = User.find_by(email: params[:email])
        if user&.valid_password?(params[:password])
          token = JsonWebToken.encode(user_id: user.id)
          render json: { token: token, user: user_json(user) }
        else
          render json: { error: 'Invalid email or password' }, status: :unauthorized
        end
      end

      def logout
        render json: { message: 'Logged out' }
      end

      def omniauth_callback
        user = User.from_omniauth(request.env['omniauth.auth'])
        token = JsonWebToken.encode(user_id: user.id)
        redirect_to "#{ENV.fetch('FRONTEND_URL', 'http://localhost:5173')}/auth/callback?token=#{token}",
                    allow_other_host: true
      end

      private

      def signup_params
        params.permit(:email, :password, :username, :display_name)
      end

      def user_json(user)
        { id: user.id, email: user.email, username: user.username, display_name: user.display_name }
      end
    end
  end
end
