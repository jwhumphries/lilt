# frozen_string_literal: true

class WordCacheService
  STALE_AFTER = 30.days

  def self.fetch(words)
    cached = Word.where(word: words).index_by(&:word)

    words.each_with_object({}) do |w, result|
      entry = cached[w]

      if entry&.cached_at&.>(STALE_AFTER.ago)
        result[w] = {
          syllable_count: entry.syllable_count,
          stress_pattern: entry.stress_pattern,
          phonemes: entry.phonemes
        }
      else
        phonetics = DatamuseService.phonetics(w)
        next unless phonetics

        upsert(entry, w, phonetics)
        result[w] = phonetics
      end
    end
  end

  def self.upsert(entry, word, phonetics)
    attrs = phonetics.merge(cached_at: Time.current)
    if entry
      entry.update!(attrs)
    else
      Word.create!(word: word, **attrs)
    end
  rescue ActiveRecord::RecordNotUnique
    Word.find_by(word: word)&.update!(attrs)
  end
  private_class_method :upsert
end
