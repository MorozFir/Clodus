package main_test

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// EN: stdioSession drives `clodus serve --mcp` through its standard streams.
// RU: stdioSession управляет `clodus serve --mcp` через его стандартные потоки.
type stdioSession struct {
	t      *testing.T
	cmd    *exec.Cmd
	stdin  io.WriteCloser
	stdout *bufio.Reader
	stderr *bytes.Buffer
}

func startServe(t *testing.T) *stdioSession {
	t.Helper()
	bin := buildBinary(t)
	ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
	t.Cleanup(cancel)
	work := t.TempDir()
	cmd := exec.CommandContext(ctx, bin, "serve", "--mcp")
	cmd.Dir = work
	cmd.Env = append(os.Environ(), "HOME="+work, "XDG_CONFIG_HOME="+work)
	stdin, err := cmd.StdinPipe()
	require.NoError(t, err)
	stdoutPipe, err := cmd.StdoutPipe()
	require.NoError(t, err)
	stderr := &bytes.Buffer{}
	cmd.Stderr = stderr
	require.NoError(t, cmd.Start())
	s := &stdioSession{t: t, cmd: cmd, stdin: stdin, stdout: bufio.NewReader(stdoutPipe), stderr: stderr}
	s.call(1, "initialize", map[string]any{
		"protocolVersion": "2025-06-18",
		"capabilities":    map[string]any{},
		"clientInfo":      map[string]any{"name": "e2e", "version": "0"},
	})
	s.notify("notifications/initialized")
	return s
}

func (s *stdioSession) send(message map[string]any) {
	s.t.Helper()
	message["jsonrpc"] = "2.0"
	line, err := json.Marshal(message)
	require.NoError(s.t, err)
	_, err = s.stdin.Write(append(line, '\n'))
	require.NoError(s.t, err)
}

func (s *stdioSession) notify(method string) {
	s.t.Helper()
	s.send(map[string]any{"method": method})
}

// EN: call sends a request and returns the result object of the response with the same id.
// RU: call отправляет запрос и возвращает объект result ответа с тем же id.
func (s *stdioSession) call(id int, method string, params any) json.RawMessage {
	s.t.Helper()
	s.send(map[string]any{"id": id, "method": method, "params": params})
	for {
		line := readLineWithin(s.t, s.stdout, 30*time.Second)
		var resp struct {
			ID     *int            `json:"id"`
			Result json.RawMessage `json:"result"`
			Error  json.RawMessage `json:"error"`
		}
		require.NoError(s.t, json.Unmarshal([]byte(line), &resp), "response: %q", line)
		if resp.ID == nil || *resp.ID != id {
			continue
		}
		require.Empty(s.t, resp.Error, "protocol error: %s", resp.Error)
		return resp.Result
	}
}

// EN: finish closes stdin and requires a clean exit.
// RU: finish закрывает stdin и требует чистого завершения.
func (s *stdioSession) finish() {
	s.t.Helper()
	require.NoError(s.t, s.stdin.Close())
	waited := make(chan error, 1)
	go func() { waited <- s.cmd.Wait() }()
	select {
	case err := <-waited:
		var exitErr *exec.ExitError
		if errors.As(err, &exitErr) {
			s.t.Fatalf("exit code %d, stderr:\n%s", exitErr.ExitCode(), s.stderr.String())
		}
		require.NoError(s.t, err)
	case <-time.After(30 * time.Second):
		s.t.Fatalf("the server did not exit after stdin was closed, stderr:\n%s", s.stderr.String())
	}
}

func TestE2E_ServeMCPListsResearchTools(t *testing.T) {
	s := startServe(t)

	result := s.call(2, "tools/list", map[string]any{})

	var listed struct {
		Tools []struct {
			Name         string         `json:"name"`
			InputSchema  map[string]any `json:"inputSchema"`
			OutputSchema map[string]any `json:"outputSchema"`
		} `json:"tools"`
	}
	require.NoError(t, json.Unmarshal(result, &listed))
	byName := map[string]map[string]any{}
	for _, tool := range listed.Tools {
		byName[tool.Name] = tool.InputSchema
		assert.NotEmpty(t, tool.OutputSchema, "%s declares an output schema", tool.Name)
	}
	for _, name := range []string{"research_web_search", "research_docs_search", "research_code_search", "research_paper_search", "research_fetch"} {
		require.Contains(t, byName, name)
		assert.Equal(t, false, byName[name]["additionalProperties"], "%s has a strict input schema", name)
	}
	s.finish()
}

func TestE2E_ResearchFetchOverMCPRejectsPrivateAddress(t *testing.T) {
	s := startServe(t)

	result := s.call(2, "tools/call", map[string]any{"name": "research_fetch", "arguments": map[string]any{"url": "http://127.0.0.1:1/internal"}})

	var call struct {
		IsError bool `json:"isError"`
		Content []struct {
			Text string `json:"text"`
		} `json:"content"`
	}
	require.NoError(t, json.Unmarshal(result, &call))
	assert.True(t, call.IsError)
	require.NotEmpty(t, call.Content)
	text := call.Content[0].Text
	assert.Contains(t, text, "private-address")
	assert.NotContains(t, text, "goroutine")
	assert.NotContains(t, text, ".go:")
	s.finish()
}

func TestE2E_ResearchSearchOverMCPWithoutProviderNamesTheClass(t *testing.T) {
	s := startServe(t)

	result := s.call(2, "tools/call", map[string]any{"name": "research_web_search", "arguments": map[string]any{"query": "anything"}})

	var call struct {
		IsError bool `json:"isError"`
		Content []struct {
			Text string `json:"text"`
		} `json:"content"`
	}
	require.NoError(t, json.Unmarshal(result, &call))
	assert.True(t, call.IsError)
	require.NotEmpty(t, call.Content)
	assert.Equal(t, "no provider for class web", call.Content[0].Text)
	s.finish()
}

func TestE2E_ResearchFetchRejectsPrivateAddress(t *testing.T) {
	tests := []struct {
		name string
		args []string
		want string
	}{
		{"loopback", []string{"research", "fetch", "http://127.0.0.1:9/"}, "private-address"},
		{"metadata address", []string{"research", "fetch", "--json", "http://169.254.169.254/latest/meta-data/"}, "private-address"},
		{"file scheme", []string{"research", "fetch", "file:///etc/passwd"}, "scheme"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			code, stdout, stderr := runBinary(t, tt.args...)

			assert.Equal(t, 1, code, "stderr: %s", stderr)
			assert.Empty(t, stdout)
			assert.Contains(t, stderr, tt.want)
		})
	}
}

func TestE2E_ResearchSearchWithoutProviderFails(t *testing.T) {
	code, stdout, stderr := runBinary(t, "research", "web-search", "--json", "anything")

	assert.Equal(t, 1, code)
	assert.Empty(t, stdout)
	assert.Contains(t, stderr, "no provider for class web")
}

func TestE2E_ResearchUsageErrors(t *testing.T) {
	tests := []struct {
		args []string
		want string
	}{
		{[]string{"research", "web-search"}, "web-search"},
		{[]string{"research", "fetch"}, "fetch"},
		{[]string{"research", "web-search", "--bogus", "query"}, "--bogus"},
	}
	for _, tt := range tests {
		t.Run(strings.Join(tt.args, " "), func(t *testing.T) {
			code, stdout, stderr := runBinary(t, tt.args...)

			assert.Equal(t, 2, code, "stderr: %s", stderr)
			assert.Empty(t, stdout)
			assert.Contains(t, stderr, tt.want, "the message or the usage text names the command or flag")
			assert.NotContains(t, stderr, "unknown command", "research is a known command")
		})
	}
}

func TestE2E_ResearchHelpListsSubcommands(t *testing.T) {
	code, stdout, stderr := runBinary(t, "research", "--help")

	require.Equal(t, 0, code, "stderr: %s", stderr)
	for _, name := range []string{"web-search", "docs-search", "code-search", "paper-search", "fetch"} {
		assert.Contains(t, stdout, name, fmt.Sprintf("help:\n%s", stdout))
	}
}
