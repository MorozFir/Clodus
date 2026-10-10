package tools_test

import (
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/testutil"
)

// EN: The CLI search commands reject what the MCP input schema rejects (an empty query): the command fails, nothing is
// EN: printed to stdout and no provider is called.
// RU: Команды поиска CLI отклоняют то, что отклоняет входная схема MCP (пустой запрос): команда завершается ошибкой,
// RU: в stdout ничего не печатается, провайдеры не вызываются.
func TestCLI_EmptyQueryIsRejectedLikeMCP(t *testing.T) {
	cliNames := map[provider.Class]string{
		provider.ClassWeb: "web-search", provider.ClassDocs: "docs-search", provider.ClassCode: "code-search", provider.ClassPaper: "paper-search",
	}
	for _, class := range allClasses {
		for _, asJSON := range []bool{true, false} {
			name := string(class)
			if asJSON {
				name += " json"
			}
			t.Run(name, func(t *testing.T) {
				fake := fakeFor("a")
				h := newHarness(t, harnessOptions{providers: asProviders(fake)})
				session := h.connect(t)
				res := callTool(t, session, toolNames[class], map[string]any{"query": ""})
				require.True(t, res.IsError, "the MCP tool rejects an empty query")
				require.Contains(t, resultText(t, res), "invalid arguments")
				args := []string{cliNames[class]}
				if asJSON {
					args = append(args, "--json")
				}
				args = append(args, "--", "")

				stdout, _, err := runCLI(t, h, args...)

				require.Error(t, err, "the CLI rejects what the MCP tool rejects")
				assert.Contains(t, err.Error(), "query", "the error names the argument")
				assert.Empty(t, stdout)
				assert.Zero(t, fake.Calls(), "no provider is called for an empty query")
			})
		}
	}
}

// EN: `research fetch --session ""` is rejected like {"session_id":""} over MCP, and the page is not requested.
// RU: `research fetch --session ""` отклоняется так же, как {"session_id":""} через MCP, страница не запрашивается.
func TestCLI_EmptySessionIsRejectedLikeMCP(t *testing.T) {
	var hits atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		hits.Add(1)
		w.Header().Set("Content-Type", "text/plain")
		_, _ = w.Write([]byte("page"))
	}))
	t.Cleanup(srv.Close)
	h := newHarness(t, harnessOptions{policy: testutil.AllowServers(srv)})
	session := h.connect(t)
	res := callTool(t, session, "research_fetch", map[string]any{"url": srv.URL + "/p", "session_id": ""})
	require.True(t, res.IsError, "the MCP tool rejects an empty session id")
	require.Contains(t, resultText(t, res), "invalid arguments")
	hits.Store(0)

	stdout, _, err := runCLI(t, h, "fetch", "--json", "--session", "", srv.URL+"/p")

	require.Error(t, err, "the CLI rejects what the MCP tool rejects")
	assert.Contains(t, err.Error(), "session", "the error names the argument")
	assert.Empty(t, stdout)
	assert.Zero(t, hits.Load(), "the page is not requested")
}
