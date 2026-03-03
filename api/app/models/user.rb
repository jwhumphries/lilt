# frozen_string_literal: true

class User < ApplicationRecord
  devise :database_authenticatable, :registerable,
         :recoverable, :rememberable, :validatable,
         :omniauthable, omniauth_providers: %i[google_oauth2 github]

  has_many :documents, dependent: :destroy
  has_many :tags, dependent: :destroy

  validates :username,
            presence: true,
            uniqueness: { case_sensitive: false },
            format: { with: /\A[a-z0-9_]+\z/,
                      message: 'only allows lowercase letters, numbers, and underscores' }

  def self.from_omniauth(auth)
    record = where(provider: auth.provider, uid: auth.uid).first_or_initialize
    initialize_new_oauth_user(record, auth) unless record.persisted?
    record
  end

  private_class_method def self.initialize_new_oauth_user(record, auth)
    base = set_oauth_attributes(record, auth)
    retries = 0
    begin
      record.username = unique_username(base)
      record.save!
    rescue ActiveRecord::RecordNotUnique
      raise if (retries += 1) > 5

      retry
    end
  end

  private_class_method def self.set_oauth_attributes(record, auth)
    email = auth.info.email.presence || "#{auth.uid}@#{auth.provider}.oauth"
    record.email = email
    record.password = Devise.friendly_token[0, 20]
    record.display_name = auth.info.name.presence || auth.info.nickname.presence || 'User'
    email.split('@').first.downcase.gsub(/[^a-z0-9_]/, '_').first(20)
  end

  private_class_method def self.unique_username(base)
    root = base.presence || 'user'
    candidate = root
    counter = 2
    loop do
      return candidate unless exists?(username: candidate)

      candidate = "#{root}_#{counter}"
      counter += 1
    end
  end
end
