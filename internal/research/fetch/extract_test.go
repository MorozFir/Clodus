package fetch_test

import (
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/fetch"
)

func TestExtract_PrefersArticleOverNavigation(t *testing.T) {
	title, text, err := fetch.Extract(fixture(t, "article.html"), "text/html; charset=utf-8", "https://example.test/articles/queues")

	require.NoError(t, err)
	assert.Equal(t, "Designing Resilient Queues", title)
	assert.Contains(t, text, "A queue between two services is a promise")
	assert.Contains(t, text, "dead-letter queue")
	for _, noise := range []string{"Pricing and plans", "Sign in to your account", "Cookie preferences", "Copyright 2026", "We are hiring", "Related links"} {
		assert.NotContains(t, text, noise)
	}
}

func TestExtract_NormalizesWhitespace(t *testing.T) {
	_, text, err := fetch.Extract(fixture(t, "article.html"), "text/html", "https://example.test/articles/queues")

	require.NoError(t, err)
	assert.NotEmpty(t, text)
	assert.Equal(t, strings.TrimSpace(text), text, "no leading or trailing whitespace")
	assert.NotContains(t, text, "  ", "no runs of spaces")
	assert.NotContains(t, text, "\t")
	assert.NotContains(t, text, "\r")
	assert.NotContains(t, text, "\n\n\n", "no runs of blank lines")
}

func TestExtract_ContentTypes(t *testing.T) {
	html := fixture(t, "redirect-target.html")
	tests := []struct {
		name        string
		contentType string
		body        []byte
		wantTitle   string
		wantText    string
	}{
		{"html", "text/html", html, "Moved Documentation Page", "permanent redirect"},
		{"html with parameters", "text/html; charset=UTF-8", html, "Moved Documentation Page", "permanent redirect"},
		{"xhtml", "application/xhtml+xml", html, "Moved Documentation Page", "permanent redirect"},
		{"plain text as is", "text/plain", []byte("line one\n\nline  two"), "", "line one\n\nline  two"},
		{"plain text with parameters", "text/plain; charset=utf-8", []byte("hello"), "", "hello"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			title, text, err := fetch.Extract(tt.body, tt.contentType, "https://example.test/page")

			require.NoError(t, err)
			assert.Equal(t, tt.wantTitle, title)
			assert.Contains(t, text, tt.wantText)
		})
	}
}

func TestExtract_UnsupportedContentCarriesContentType(t *testing.T) {
	tests := []struct {
		contentType string
		wantInError string
	}{
		{"application/pdf", "application/pdf"},
		{"image/png", "image/png"},
		{"application/octet-stream", "application/octet-stream"},
		{"application/pdf; version=1.7", "application/pdf"},
		{"", ""},
	}
	for _, tt := range tests {
		t.Run(tt.contentType, func(t *testing.T) {
			_, _, err := fetch.Extract([]byte("%PDF-1.4"), tt.contentType, "https://example.test/file")

			require.ErrorIs(t, err, fetch.ErrUnsupportedContent)
			assert.Contains(t, err.Error(), tt.wantInError)
		})
	}
}
