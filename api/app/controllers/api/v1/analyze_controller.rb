# frozen_string_literal: true

module Api
  module V1
    class AnalyzeController < ApplicationController
      WORDS_LIMIT = 100

      def words
        raw = Array(params[:words]).first(WORDS_LIMIT)
        words = raw.map { |w| w.to_s.strip.downcase }.reject(&:empty?).uniq
        render json: { words: WordCacheService.fetch(words) }
      end

      def rhymes
        word = params[:word].to_s.strip.downcase
        return render json: { rhymes: [] } if word.blank?

        render json: { rhymes: DatamuseService.rhymes(word) }
      end
    end
  end
end
