package tools_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"unicode/utf8"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/testutil"
)

// EN: hostile holds terminal control sequences planted by a remote party: an OSC title change, a screen clear, a C1
// EN: control sequence introducer and DEL.
// RU: hostile содержит управляющие терминальные последовательности, подложенные удаленной стороной: смену заголовка
// RU: окна (OSC), очистку экрана, управляющую последовательность C1 и DEL.
const hostile = "\x1b]0;pwned\x07\x1b[2J\u009b31m\x7f"

// EN: assertNoControl fails when the text holds a C0 control other than newline and tab, DEL or a C1 control.
// RU: assertNoControl падает, если текст содержит управляющий символ C0, кроме перевода строки и табуляции, DEL или C1.
func assertNoControl(t *testing.T, text string) {
	t.Helper()
	for _, bad := range []string{"\x1b", "\x07", "\x7f", "\u009b", "\x1b]0;pwned\x07", "\x1b[2J"} {
		assert.NotContains(t, text, bad, "output: %q", text)
	}
	for _, r := range text {
		bad := (r < 0x20 && r != '\n' && r != '\t') || r == 0x7f || (r >= 0x80 && r <= 0x9f)
		assert.False(t, bad, "control character %U in output %q", r, text)
	}
}

// EN: The human-readable output of the fetch command carries no control characters from the page text, while newline
// EN: and tab survive and the --json output equals the MCP result with the raw text unchanged.
// RU: Читаемый вывод команды fetch не содержит управляющих символов из текста страницы, перевод строки и табуляция
// RU: сохраняются, а вывод --json равен результату MCP с неизмененным исходным текстом.
func TestCLI_FetchTextOutputNeutralizesControlCharactersFromText(t *testing.T) {
	body := "first line\n\tindented " + hostile + "tail\nsecond line"
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		_, _ = w.Write([]byte(body))
	}))
	t.Cleanup(srv.Close)
	h := newHarness(t, harnessOptions{policy: testutil.AllowServers(srv)})
	session := h.connect(t)

	stdout, _, err := runCLI(t, h, "fetch", srv.URL)
	require.NoError(t, err)
	jsonOut, _, err := runCLI(t, h, "fetch", "--json", srv.URL)
	require.NoError(t, err)
	res := callTool(t, session, "research_fetch", map[string]any{"url": srv.URL, "session_id": "s-json"})

	assertNoControl(t, stdout)
	assert.Contains(t, stdout, "first line\n\tindented ", "newline and tab survive")
	assert.Contains(t, stdout, "tail\nsecond line", "text around the sequences survives")
	assert.True(t, utf8.ValidString(stdout))
	var decoded map[string]any
	require.NoError(t, json.Unmarshal([]byte(jsonOut), &decoded))
	assert.Equal(t, body, decoded["text"], "the JSON output keeps the raw text")
	mcpJSON, err := json.Marshal(structured(t, res))
	require.NoError(t, err)
	var mcpDecoded map[string]any
	require.NoError(t, json.Unmarshal(mcpJSON, &mcpDecoded))
	assert.Equal(t, mcpDecoded["text"], decoded["text"], "the CLI JSON text equals the MCP text")
	entries, err := h.log.Entries(bgCtx(t), decoded["session_id"].(string))
	require.NoError(t, err)
	require.NotEmpty(t, entries)
	assert.Equal(t, body, entries[0].Text, "the stored text is unchanged")
}

// EN: The title of an HTML page is neutralised in the human-readable fetch output as well.
// RU: Заголовок HTML-страницы также нейтрализуется в читаемом выводе fetch.
func TestCLI_FetchTextOutputNeutralizesControlCharactersFromTitle(t *testing.T) {
	para := strings.Repeat("A paragraph of the article that readability keeps as the main content. ", 12)
	doc := `<!DOCTYPE html><html><head><title>Queues ` + hostile + ` end</title></head><body><article><h1>Queues ` + hostile +
		` end</h1><p>` + para + `</p><p>` + para + `</p></article></body></html>`
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		_, _ = w.Write([]byte(doc))
	}))
	t.Cleanup(srv.Close)
	h := newHarness(t, harnessOptions{policy: testutil.AllowServers(srv)})

	jsonOut, _, err := runCLI(t, h, "fetch", "--json", srv.URL)
	require.NoError(t, err)
	var decoded map[string]any
	require.NoError(t, json.Unmarshal([]byte(jsonOut), &decoded))
	title, _ := decoded["title"].(string)
	require.Contains(t, title, "\x1b", "precondition: the extracted title keeps the raw control characters")
	stdout, _, err := runCLI(t, h, "fetch", srv.URL)

	require.NoError(t, err)
	assertNoControl(t, stdout)
	assert.Contains(t, stdout, "Queues", "the title text survives")
	assert.Contains(t, stdout, "A paragraph of the article")
}

// EN: The human-readable output of every search command carries no control characters from titles, snippets, URLs and
// EN: provider notes, while the --json output equals the MCP result.
// RU: Читаемый вывод каждой поисковой команды не содержит управляющих символов из заголовков, фрагментов, URL и
// RU: примечаний провайдера, а вывод --json равен результату MCP.
func TestCLI_SearchTextOutputNeutralizesControlCharacters(t *testing.T) {
	commands := map[provider.Class]string{
		provider.ClassWeb:   "web-search",
		provider.ClassDocs:  "docs-search",
		provider.ClassCode:  "code-search",
		provider.ClassPaper: "paper-search",
	}
	for class, command := range commands {
		t.Run(command, func(t *testing.T) {
			hostileProvider := fakeFor("evil").Do(func(context.Context, provider.Query) (provider.Response, error) {
				return provider.Response{
					Items: []provider.Item{
						{
							URL:     "https://evil.example.test/a" + hostile + "b",
							Title:   "Title\twith tab " + hostile + " end",
							Snippet: "Snippet " + hostile + "\nsecond snippet line",
						},
						{URL: "https://evil.example.test/plain", Title: "Plain title", Snippet: "plain snippet"},
					},
					Notes: []string{"note " + hostile + " end"},
				}, nil
			})
			h := newHarness(t, harnessOptions{providers: asProviders(hostileProvider)})
			session := h.connect(t)

			stdout, _, err := runCLI(t, h, command, "query")
			require.NoError(t, err)
			jsonOut, _, err := runCLI(t, h, command, "--json", "query")
			require.NoError(t, err)
			res := callTool(t, session, toolNames[class], map[string]any{"query": "query"})

			assertNoControl(t, stdout)
			assert.Contains(t, stdout, "Title\twith tab ", "tab survives")
			assert.Contains(t, stdout, "\n", "newlines survive")
			assert.Contains(t, stdout, "Plain title")
			assert.Contains(t, stdout, "https://evil.example.test/plain")
			mcpJSON, err := json.Marshal(structured(t, res))
			require.NoError(t, err)
			assert.JSONEq(t, string(mcpJSON), jsonOut, "the JSON output equals the MCP result")
			var decoded struct {
				Items []struct {
					URL     string `json:"url"`
					Title   string `json:"title"`
					Snippet string `json:"snippet"`
				} `json:"items"`
			}
			require.NoError(t, json.Unmarshal([]byte(jsonOut), &decoded))
			require.Len(t, decoded.Items, 2)
			assert.Contains(t, decoded.Items[0].Title, hostile, "the JSON output keeps the raw title")
			assert.Contains(t, decoded.Items[0].Snippet, hostile, "the JSON output keeps the raw snippet")
			assert.Contains(t, decoded.Items[0].URL, hostile, "the JSON output keeps the raw URL")
		})
	}
}
