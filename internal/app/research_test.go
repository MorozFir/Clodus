package app_test

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/app"
	"github.com/MorozFir/clodus/internal/research/fetch"
	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/testutil"
	"github.com/MorozFir/clodus/internal/state"
)

const researchConfig = "research:\n  providers: [fake]\n"

// EN: runWith writes the files into a fresh working directory, runs app.Run there and returns the directory with the outputs.
// RU: runWith записывает файлы в новый рабочий каталог, запускает там app.Run и возвращает каталог с выводом.
func runWith(t *testing.T, files map[string]string, args []string, opts ...fx.Option) (dir string, code int, stdout, stderr string) {
	t.Helper()
	dir = t.TempDir()
	for name, body := range files {
		path := filepath.Join(dir, name)
		require.NoError(t, os.MkdirAll(filepath.Dir(path), 0o700))
		require.NoError(t, os.WriteFile(path, []byte(body), 0o600))
	}
	t.Chdir(dir)
	var out, errOut bytes.Buffer
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	code = app.Run(ctx, args, app.IO{In: bytes.NewReader(nil), Out: &out, Err: &errOut}, opts...)
	return dir, code, out.String(), errOut.String()
}

func fakeProvider() fx.Option {
	return provider.AsProvider(func() *testutil.Fake {
		return testutil.NewFake("fake", provider.ClassWeb, provider.ClassDocs, provider.ClassCode, provider.ClassPaper)
	})
}

func TestRun_ResearchCommandsRegistered(t *testing.T) {
	t.Run("root help lists the research group", func(t *testing.T) {
		_, code, stdout, _ := runWith(t, nil, []string{"--help"})

		assert.Equal(t, 0, code)
		assert.Contains(t, stdout, "research")
	})
	t.Run("research help lists every subcommand", func(t *testing.T) {
		_, code, stdout, stderr := runWith(t, nil, []string{"research", "--help"})

		assert.Equal(t, 0, code, stderr)
		for _, name := range []string{"web-search", "docs-search", "code-search", "paper-search", "fetch"} {
			assert.Contains(t, stdout, name)
		}
	})
}

func TestRun_ResearchWebSearchJSONWithRegisteredProvider(t *testing.T) {
	dir, code, stdout, stderr := runWith(t, map[string]string{".clodus/config.yaml": researchConfig},
		[]string{"research", "web-search", "--json", "--limit", "3", "hello world"}, fakeProvider())

	require.Equal(t, 0, code, stderr)
	var out struct {
		ServedBy string `json:"served_by"`
		Items    []struct {
			URL      string `json:"url"`
			Provider string `json:"provider"`
		} `json:"items"`
		Failures []json.RawMessage `json:"failures"`
	}
	require.NoError(t, json.Unmarshal([]byte(stdout), &out), "stdout: %q", stdout)
	assert.Equal(t, "fake", out.ServedBy)
	require.NotEmpty(t, out.Items)
	assert.Equal(t, "fake", out.Items[0].Provider)
	assert.NotNil(t, out.Failures, "failures is an empty array, not null")
	assert.Equal(t, 1, strings.Count(strings.TrimRight(stdout, "\n"), "\n")+1, "the JSON is printed on one line")

	// EN: With the guard wired, a non-local provider yields a per-attempt line (provider, cost) and a per-tool-call line.
	// RU: При подключенном guard нелокальный провайдер дает строку попытки (провайдер, стоимость) и строку вызова инструмента.
	auditText := testutil.ReadAuditText(t, filepath.Join(dir, ".clodus"))
	var lines []struct {
		Tool     string `json:"tool"`
		Status   string `json:"status"`
		Provider string `json:"provider"`
	}
	for _, raw := range strings.Split(strings.TrimSpace(auditText), "\n") {
		var rec struct {
			Tool     string `json:"tool"`
			Status   string `json:"status"`
			Provider string `json:"provider"`
		}
		require.NoError(t, json.Unmarshal([]byte(raw), &rec), "audit line: %q", raw)
		lines = append(lines, rec)
	}
	require.Len(t, lines, 2)
	providers := 0
	for _, rec := range lines {
		assert.Equal(t, "research_web_search", rec.Tool)
		assert.Equal(t, "ok", rec.Status)
		if rec.Provider == "fake" {
			providers++
		}
	}
	assert.Equal(t, 1, providers, "exactly the per-attempt line names the provider")
	assert.NotContains(t, auditText, "hello world", "the audit log holds no query text")
}

func TestRun_ResearchNoProviderConfigured(t *testing.T) {
	_, code, stdout, stderr := runWith(t, nil, []string{"research", "web-search", "hello"})

	assert.Equal(t, 1, code)
	assert.Empty(t, stdout)
	assert.Contains(t, stderr, "no provider for class web")
}

func TestRun_ResearchUsageErrorExitsWithUsageCode(t *testing.T) {
	_, code, _, stderr := runWith(t, nil, []string{"research", "web-search"})

	assert.Equal(t, 2, code)
	assert.Contains(t, stderr, "web-search", "the usage text of the research command is shown")
}

func TestRun_ResearchFetchRejectsPrivateAddress(t *testing.T) {
	for _, args := range [][]string{
		{"research", "fetch", "http://127.0.0.1:1/internal"},
		{"research", "fetch", "--json", "http://169.254.169.254/latest/meta-data/"},
	} {
		t.Run(strings.Join(args, " "), func(t *testing.T) {
			_, code, stdout, stderr := runWith(t, nil, args)

			assert.Equal(t, 1, code)
			assert.Empty(t, stdout)
			assert.Contains(t, stderr, "private-address")
		})
	}
	t.Run("scheme", func(t *testing.T) {
		_, code, _, stderr := runWith(t, nil, []string{"research", "fetch", "file:///etc/passwd"})

		assert.Equal(t, 1, code)
		assert.Contains(t, stderr, "scheme")
	})
}

func TestRun_ResearchFetchStoresLogRowInStateDatabase(t *testing.T) {
	page := newArticleServer(t)
	allow := fx.Decorate(func(_ *fetch.Fetcher) *fetch.Fetcher {
		return fetch.New(testutil.Settings().Fetch, fetch.WithPolicy(testutil.AllowServers(page)))
	})

	dir, code, stdout, stderr := runWith(t, nil, []string{"research", "fetch", "--json", "--session", "s-app", page.URL + "/article"}, allow)

	require.Equal(t, 0, code, stderr)
	var out struct {
		SessionID string `json:"session_id"`
		Title     string `json:"title"`
		Status    string `json:"status"`
	}
	require.NoError(t, json.Unmarshal([]byte(stdout), &out), "stdout: %q", stdout)
	assert.Equal(t, "s-app", out.SessionID)
	assert.Equal(t, "Designing Resilient Queues", out.Title)
	assert.Equal(t, "ok", out.Status)

	ctx := context.Background()
	store, err := state.Open(ctx, filepath.Join(dir, ".clodus"), fetch.Migration())
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	rows, err := fetch.NewLog(store.DB()).Entries(ctx, "s-app")
	require.NoError(t, err)
	require.Len(t, rows, 1)
	assert.Equal(t, page.URL+"/article", rows[0].URL)
	assert.Contains(t, rows[0].Text, "dead-letter queue")
	records := testutil.ReadAudit(t, filepath.Join(dir, ".clodus"))
	require.Len(t, records, 1)
	assert.Equal(t, "research_fetch", records[0].Tool)
	assert.Equal(t, "ok", records[0].Status)
}

func newArticleServer(t *testing.T) *httptest.Server {
	t.Helper()
	body, err := os.ReadFile(filepath.Join("..", "research", "fetch", "testdata", "article.html"))
	require.NoError(t, err)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		_, _ = w.Write(body)
	}))
	t.Cleanup(srv.Close)
	return srv
}

// EN: lockedBuffer is a bytes.Buffer safe for concurrent writes and reads.
// RU: lockedBuffer - bytes.Buffer, безопасный для одновременной записи и чтения.
type lockedBuffer struct {
	mu  sync.Mutex
	buf bytes.Buffer
}

func (b *lockedBuffer) Write(p []byte) (int, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buf.Write(p)
}

func (b *lockedBuffer) String() string {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buf.String()
}

func TestRun_ServeMCPListsResearchTools(t *testing.T) {
	t.Chdir(t.TempDir())
	stdinReader, stdinWriter := io.Pipe()
	out := &lockedBuffer{}
	var errOut lockedBuffer
	ctx, cancel := context.WithTimeout(context.Background(), 40*time.Second)
	defer cancel()
	done := make(chan int, 1)
	go func() {
		done <- app.Run(ctx, []string{"serve", "--mcp"}, app.IO{In: stdinReader, Out: out, Err: &errOut})
	}()
	send := func(line string) {
		_, err := io.WriteString(stdinWriter, line+"\n")
		require.NoError(t, err)
	}
	waitFor := func(fragment string) {
		require.Eventually(t, func() bool { return strings.Contains(out.String(), fragment) }, 15*time.Second, 20*time.Millisecond,
			"no response containing %q, stderr:\n%s", fragment, errOut.String())
	}

	send(`{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"app-test","version":"0"}}}`)
	waitFor(`"id":1`)
	send(`{"jsonrpc":"2.0","method":"notifications/initialized"}`)
	send(`{"jsonrpc":"2.0","id":2,"method":"tools/list"}`)
	waitFor(`"id":2`)
	require.NoError(t, stdinWriter.Close())

	select {
	case code := <-done:
		assert.Equal(t, 0, code, errOut.String())
	case <-time.After(20 * time.Second):
		t.Fatal("Run did not return after stdin was closed")
	}
	var listed struct {
		Result struct {
			Tools []struct {
				Name string `json:"name"`
			} `json:"tools"`
		} `json:"result"`
	}
	scanner := bufio.NewScanner(strings.NewReader(out.String()))
	scanner.Buffer(make([]byte, 0, 1<<20), 1<<20)
	for scanner.Scan() {
		var line struct {
			ID int `json:"id"`
		}
		if json.Unmarshal(scanner.Bytes(), &line) == nil && line.ID == 2 {
			require.NoError(t, json.Unmarshal(scanner.Bytes(), &listed))
		}
	}
	names := make([]string, 0, len(listed.Result.Tools))
	for _, tool := range listed.Result.Tools {
		names = append(names, tool.Name)
	}
	assert.Subset(t, names, []string{"research_web_search", "research_docs_search", "research_code_search", "research_paper_search", "research_fetch"})
}
