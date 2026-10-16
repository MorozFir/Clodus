package free_test

import (
	"context"
	"net/http"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/provider"
)

const arxivErrorFeed = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom"><entry><id>http://arxiv.org/api/errors#incorrect_id_format_for_</id><title>Error</title><summary>incorrect id format</summary><link href="http://arxiv.org/api/errors#incorrect_id_format_for_" rel="alternate" type="text/html"/></entry></feed>`

// EN: finding f-62506fdd36ee - a 200 feed whose only entry points to the arXiv API errors page is a provider failure.
// RU: finding f-62506fdd36ee - лента 200 с единственной записью на страницу ошибок API arXiv - это сбой провайдера.
func TestArxiv_ErrorEntryIsProviderFailure(t *testing.T) {
	a, _ := arxivServer(t, http.StatusOK, "application/atom+xml", []byte(arxivErrorFeed))

	resp, err := a.Search(context.Background(), provider.Query{Class: provider.ClassPaper, Text: "all:[", Limit: 5})

	require.Error(t, err)
	assert.Empty(t, resp.Items)
}

// EN: finding f-62506fdd36ee - empty query text is rejected before any request is sent.
// RU: finding f-62506fdd36ee - пустой текст запроса отклоняется до отправки запроса.
func TestArxiv_EmptyTextRejectedBeforeRequest(t *testing.T) {
	a, log := arxivServer(t, http.StatusOK, "application/atom+xml", []byte(emptyFeed))

	_, err := a.Search(context.Background(), provider.Query{Class: provider.ClassPaper, Text: "", Limit: 5})

	require.Error(t, err)
	assert.Empty(t, log.all(), "no request is sent for empty text")
}

// EN: finding f-b53a4bf950a2 - arXiv skips entries whose link is not an http(s) URL with a host.
// RU: finding f-b53a4bf950a2 - arXiv пропускает записи, ссылка которых не http(s) URL с хостом.
func TestArxiv_NonHTTPSchemeLinkSkipped(t *testing.T) {
	feed := `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
<entry><id>urn:x:1</id><title>Bad scheme</title><summary>s</summary><link href="httpx://host/abs/1" rel="alternate"/></entry>
<entry><id>urn:x:2</id><title>No host</title><summary>s</summary><link href="http:///abs/2" rel="alternate"/></entry>
<entry><id>urn:x:3</id><title>Good</title><summary>s</summary><link href="https://arxiv.org/abs/3" rel="alternate"/></entry>
</feed>`
	a, _ := arxivServer(t, http.StatusOK, "application/atom+xml", []byte(feed))

	resp, err := a.Search(context.Background(), provider.Query{Class: provider.ClassPaper, Text: "topic", Limit: 10})

	require.NoError(t, err)
	require.Len(t, resp.Items, 1)
	assert.Equal(t, "https://arxiv.org/abs/3", resp.Items[0].URL)
}

// EN: finding f-b53a4bf950a2 - Context7 drops sections whose source is not an http(s) URL with a host.
// RU: finding f-b53a4bf950a2 - Context7 отбрасывает разделы, источник которых не http(s) URL с хостом.
func TestContext7_NonHTTPSchemeSourceSkipped(t *testing.T) {
	docs := "### Bad scheme\n\nSource: httpx://host/x\n\nbody one" +
		"\n--------------------------------\n" +
		"### No host\n\nSource: http:///x\n\nbody two" +
		"\n--------------------------------\n" +
		"### Good\n\nSource: https://example.com/doc\n\nbody three"
	fake := newMCPFake(t, map[string]toolReply{
		"resolve-library-id": {text: fixtureText(t, "context7-resolve.json")},
		"query-docs":         {text: docs},
	})
	c := context7With(t, fake)

	resp, err := c.Search(context.Background(), provider.Query{Class: provider.ClassDocs, Text: "linters", Library: "golangci-lint", Limit: 10})

	require.NoError(t, err)
	require.Len(t, resp.Items, 1)
	assert.Equal(t, "https://example.com/doc", resp.Items[0].URL)
}
