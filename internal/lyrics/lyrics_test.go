package lyrics

import (
	_ "embed"
	"encoding/json"
	"testing"

	"github.com/spf13/afero"
)

//go:embed testdata/counts.json
var countsJSON []byte

func TestCountMatchesFixture(t *testing.T) {
	var cases []struct {
		Name    string `json:"name"`
		Content string `json:"content"`
		Words   int    `json:"words"`
		Lines   int    `json:"lines"`
	}
	if err := json.Unmarshal(countsJSON, &cases); err != nil {
		t.Fatalf("decode fixture: %v", err)
	}
	if len(cases) < 15 {
		t.Fatalf("fixture has %d cases, want at least 15", len(cases))
	}
	for _, tc := range cases {
		t.Run(tc.Name, func(t *testing.T) {
			words, lines := Count(tc.Content)
			if words != tc.Words || lines != tc.Lines {
				t.Errorf("Count(%q) = %d words, %d lines; want %d, %d", tc.Content, words, lines, tc.Words, tc.Lines)
			}
		})
	}
}

func TestFixtureMatchesReference(t *testing.T) {
	want, err := afero.ReadFile(afero.NewOsFs(), "../../docs/reference/counts.json")
	if err != nil {
		t.Fatalf("read reference: %v", err)
	}
	if string(want) != string(countsJSON) {
		t.Error("testdata/counts.json differs from docs/reference/counts.json; copy it again")
	}
}

func TestLineEnds(t *testing.T) {
	const text = "a\r\nb\rc\n\r\nd\n"
	if got, want := NormalizeNewlines(text), "a\nb\nc\n\nd\n"; got != want {
		t.Errorf("NormalizeNewlines(%q) = %q, want %q", text, got, want)
	}
	if got, want := OneLine(text), "a b c d "; got != want {
		t.Errorf("OneLine(%q) = %q, want %q", text, got, want)
	}
}
