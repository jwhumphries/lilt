# frozen_string_literal: true

class ApplicationController < ActionController::API
  before_action :authenticate_request!

  private

  def authenticate_request!
    auth_header = request.headers['Authorization'].to_s
    return render_unauthorized unless auth_header.match?(/\ABearer /i)

    token = auth_header.split(' ', 2).last
    return render_unauthorized unless token

    decoded = JsonWebToken.decode(token)
    return render_unauthorized unless decoded

    @current_user = User.find_by(id: decoded[:user_id])
    render_unauthorized unless @current_user
  end

  attr_reader :current_user

  def render_unauthorized
    render json: { error: 'Unauthorized' }, status: :unauthorized
  end
end
