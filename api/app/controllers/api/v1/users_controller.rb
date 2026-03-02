# frozen_string_literal: true

module Api
  module V1
    class UsersController < ApplicationController
      def me
        render json: user_json(current_user)
      end

      def update
        if current_user.update(user_update_params)
          render json: user_json(current_user)
        else
          render json: { errors: current_user.errors.full_messages }, status: :unprocessable_content
        end
      end

      def update_password
        if current_user.update_with_password(password_params)
          render json: { message: 'Password updated' }
        else
          render json: { errors: current_user.errors.full_messages }, status: :unprocessable_content
        end
      end

      def destroy
        current_user.destroy
        render json: { message: 'Account deleted' }
      end

      private

      def user_update_params
        params.permit(:username, :display_name, :email)
      end

      def password_params
        params.permit(:current_password, :password, :password_confirmation)
      end

      def user_json(user)
        { id: user.id, email: user.email, username: user.username, display_name: user.display_name }
      end
    end
  end
end
