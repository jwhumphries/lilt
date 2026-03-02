# frozen_string_literal: true

class DatamuseService
  BASE_URL = 'https://api.datamuse.com/words'

  def self.phonetics(word)
    response = Faraday.get(BASE_URL, sp: word, md: 'sr', max: 1)
    entries = JSON.parse(response.body)
    return nil if entries.empty?

    entry = entries.first
    phonemes = entry['tags']&.detect { |t| t.start_with?('pron:') }&.delete_prefix('pron:')
    stress = phonemes&.scan(/[012]/)&.join(' ')

    { syllable_count: entry['numSyllables'], stress_pattern: stress, phonemes: phonemes }
  rescue StandardError
    nil
  end

  def self.rhymes(word)
    response = Faraday.get(BASE_URL, rel_rhy: word)
    JSON.parse(response.body).pluck('word')
  rescue StandardError
    []
  end
end
