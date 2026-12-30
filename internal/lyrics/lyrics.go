// Package lyrics holds the rules for reading a document's text.
package lyrics

import (
	"regexp"
	"strings"
	"unicode"
)

var (
	wordPattern    = regexp.MustCompile(`['’]?(?:[\p{L}\p{N}]\p{M}*)+(?:['’](?:[\p{L}\p{N}]\p{M}*)+)*['’]?`)
	headingPattern = regexp.MustCompile(`^\[[^\[\]]+\]$`)
)

// Count returns the number of words and lyric lines in content. Headings and
// blank lines count towards neither.
func Count(content string) (words, lines int) {
	content = strings.ReplaceAll(content, "\r\n", "\n")
	content = strings.ReplaceAll(content, "\r", "\n")
	for line := range strings.SplitSeq(content, "\n") {
		line = strings.TrimFunc(line, isSpace)
		if line == "" || headingPattern.MatchString(line) {
			continue
		}
		lines++
		words += len(wordPattern.FindAllStringIndex(line, -1))
	}
	return words, lines
}

// isSpace matches what JavaScript's trim removes, so the browser and the
// server agree on which lines are blank.
func isSpace(r rune) bool {
	return r == '\uFEFF' || (unicode.IsSpace(r) && r != '\u0085')
}
