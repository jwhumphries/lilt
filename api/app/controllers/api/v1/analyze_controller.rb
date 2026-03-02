module Api
  module V1
    class AnalyzeController < ApplicationController
      def words
        requested = params[:words].to_s
                                  .split(',')
                                  .map { |w| w.strip.downcase }
                                  .reject(&:empty?)
                                  .uniq
        render json: { words: WordCacheService.fetch(requested) }
      end

      def rhymes
        word = params[:word].to_s.strip.downcase
        return render json: { rhymes: [] } if word.blank?

        render json: { rhymes: DatamuseService.rhymes(word) }
      end
    end
  end
end
