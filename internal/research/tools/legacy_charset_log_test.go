package tools_test

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"golang.org/x/text/encoding/charmap"

	"github.com/MorozFir/clodus/internal/research/testutil"
	"github.com/MorozFir/clodus/internal/research/tools"
)

// EN: The text of a page served in a legacy charset reaches the tool result and the fetch log decoded, and the logged
// EN: hash is the hash of that text.
// RU: Текст страницы в устаревшей кодировке попадает в результат инструмента и в журнал загрузок декодированным, а
// RU: записанный хеш - это хеш этого текста.
func TestFetch_LegacyCharsetTextIsDecodedInResultAndLog(t *testing.T) {
	para := strings.Repeat("Очередь сообщений хранит задачи до обработки и позволяет повторять попытки. ", 20)
	doc := `<!DOCTYPE html><html><head><title>Очереди сообщений</title></head><body><article><h1>Очереди сообщений</h1><p>` +
		para + `</p><p>` + para + `</p></article></body></html>`
	encoded, err := charmap.Windows1251.NewEncoder().String(doc)
	require.NoError(t, err)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "text/html; charset=windows-1251")
		_, _ = w.Write([]byte(encoded))
	}))
	t.Cleanup(srv.Close)
	h := newHarness(t, harnessOptions{policy: testutil.AllowServers(srv)})

	out, err := h.svc.Fetch(bgCtx(t), tools.FetchInput{URL: srv.URL, SessionID: "s-legacy"})

	require.NoError(t, err)
	assert.Equal(t, "Очереди сообщений", out.Title)
	assert.Contains(t, out.Text, "Очередь сообщений хранит задачи до обработки")
	assert.False(t, out.Truncated)
	entries, err := h.log.Entries(bgCtx(t), "s-legacy")
	require.NoError(t, err)
	require.Len(t, entries, 1)
	assert.Contains(t, entries[0].Text, "Очередь сообщений хранит задачи до обработки", "the log stores the decoded text")
	assert.Equal(t, out.Text, entries[0].Text)
	assert.Equal(t, out.ContentHash, entries[0].ContentHash)
}
