# frozen_string_literal: true

module Api
  module V1
    class AuthController < ApplicationController
      include ActionController::Cookies

      skip_before_action :authenticate_request!,
                         only: %i[signup login omniauth_callback refresh exchange logout]

      def signup
        user = User.new(signup_params)
        if user.save
          token = JsonWebToken.encode(user_id: user.id)
          write_refresh_cookie(user)
          render json: { token: token, user: user_json(user) }, status: :created
        else
          render json: { errors: user.errors.full_messages }, status: :unprocessable_content
        end
      end

      def login
        user = User.find_by(email: params[:email])
        if user&.valid_password?(params[:password])
          token = JsonWebToken.encode(user_id: user.id)
          write_refresh_cookie(user)
          render json: { token: token, user: user_json(user) }
        else
          render json: { error: 'Invalid email or password' }, status: :unauthorized
        end
      end

      def logout
        cookies.delete(:refresh_token)
        render json: { message: 'Logged out' }
      end

      def refresh
        token = cookies[:refresh_token]
        return render_unauthorized unless token

        decoded = JsonWebToken.decode(token)
        return render_unauthorized unless decoded

        user = User.find_by(id: decoded[:user_id])
        return render_unauthorized unless user

        new_token = JsonWebToken.encode(user_id: user.id)
        write_refresh_cookie(user)
        render json: { token: new_token, user: user_json(user) }
      end

      # Handles the OAuth provider callback. Instead of putting the JWT in the redirect
      # URL (where it would appear in server logs and browser history), we store it in
      # a short-lived cache entry and redirect with a one-time exchange code.
      def omniauth_callback
        user = User.from_omniauth(request.env['omniauth.auth'])
        token = JsonWebToken.encode(user_id: user.id)
        write_refresh_cookie(user)
        code = issue_oauth_code(token, user)
        redirect_to frontend_url("/auth/callback?code=#{code}"), allow_other_host: true
      rescue StandardError => e
        Rails.logger.error("OmniAuth callback error: #{e.message}")
        redirect_to frontend_url('/login?error=oauth_failed'), allow_other_host: true
      end

      # Exchanges a short-lived one-time OAuth code for a JWT. Called by the frontend
      # callback page immediately after the OAuth redirect.
      def exchange
        code = params[:code].to_s
        data = Rails.cache.read("oauth_code:#{code}")
        return render json: { error: 'Invalid or expired code' }, status: :unauthorized unless data

        Rails.cache.delete("oauth_code:#{code}")
        render json: { token: data[:token], user: data[:user] }
      end

      private

      def signup_params
        params.permit(:email, :password, :username, :display_name)
      end

      def user_json(user)
        { id: user.id, email: user.email, username: user.username, display_name: user.display_name }
      end

      def issue_oauth_code(token, user)
        code = SecureRandom.urlsafe_base64(32)
        Rails.cache.write("oauth_code:#{code}", { token: token, user: user_json(user) },
                          expires_in: 60.seconds)
        code
      end

      def frontend_url(path)
        "#{ENV.fetch('FRONTEND_URL', 'http://localhost:5173')}#{path}"
      end

      def write_refresh_cookie(user)
        refresh_token = JsonWebToken.encode({ user_id: user.id }, 7.days.from_now)
        cookies[:refresh_token] = {
          value: refresh_token,
          httponly: true,
          secure: Rails.env.production?,
          same_site: :lax,
          expires: 7.days.from_now
        }
      end
    end
  end
end
