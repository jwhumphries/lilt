# frozen_string_literal: true

Rack::Attack.throttle('auth/login', limit: 5, period: 60) do |req|
  req.ip if req.post? && req.path == '/api/v1/auth/login'
end

Rack::Attack.throttle('auth/signup', limit: 3, period: 60) do |req|
  req.ip if req.post? && req.path == '/api/v1/auth/signup'
end

Rack::Attack.throttle('auth/refresh', limit: 10, period: 60) do |req|
  req.ip if req.post? && req.path == '/api/v1/auth/refresh'
end

Rack::Attack.throttle('auth/exchange', limit: 10, period: 60) do |req|
  req.ip if req.post? && req.path == '/api/v1/auth/exchange'
end

Rack::Attack.throttle('analyze/words', limit: 10, period: 60) do |req|
  req.ip if req.post? && req.path == '/api/v1/analyze/words'
end
