package mcp_test

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"os"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	sdk "github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/mcp"
)

const (
	echoInput  = `{"type":"object","properties":{"text":{"type":"string"}},"required":["text"],"additionalProperties":false}`
	echoOutput = `{"type":"object","properties":{"text":{"type":"string"}},"required":["text"]}`
)

// EN: syncBuffer is a bytes.Buffer safe for use from the server goroutines.
// RU: syncBuffer - bytes.Buffer, безопасный для использования из горутин сервера.
type syncBuffer struct {
	mu  sync.Mutex
	buf bytes.Buffer
}

func (b *syncBuffer) Write(p []byte) (int, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buf.Write(p)
}

func (b *syncBuffer) String() string {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buf.String()
}

func echoTool(name string, write bool, calls *atomic.Int32) mcp.Tool {
	return mcp.Tool{
		Name:        name,
		Description: "echoes the text argument",
		Input:       json.RawMessage(echoInput),
		Output:      json.RawMessage(echoOutput),
		Write:       write,
		Handler: func(_ context.Context, args json.RawMessage) (any, error) {
			if calls != nil {
				calls.Add(1)
			}
			var in struct {
				Text string `json:"text"`
			}
			if err := json.Unmarshal(args, &in); err != nil {
				return nil, err
			}
			return map[string]string{"text": in.Text}, nil
		},
	}
}

// EN: connect serves the tools over an in-memory transport and returns a connected client session.
// RU: connect публикует инструменты через транспорт в памяти и возвращает подключенную клиентскую сессию.
func connect(t *testing.T, tools []mcp.Tool, opts mcp.Options) *sdk.ClientSession {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	t.Cleanup(cancel)
	srv := mcp.NewServer(tools, opts)
	serverSide, clientSide := sdk.NewInMemoryTransports()
	serverSession, err := srv.Connect(ctx, serverSide, nil)
	require.NoError(t, err)
	t.Cleanup(func() { _ = serverSession.Close() })
	client := sdk.NewClient(&sdk.Implementation{Name: "test-client", Version: "0"}, nil)
	session, err := client.Connect(ctx, clientSide, nil)
	require.NoError(t, err)
	t.Cleanup(func() { _ = session.Close() })
	return session
}

func discardLogger() *slog.Logger {
	return slog.New(slog.NewTextHandler(&syncBuffer{}, nil))
}

func resultText(t *testing.T, res *sdk.CallToolResult) string {
	t.Helper()
	var sb strings.Builder
	for _, c := range res.Content {
		text, ok := c.(*sdk.TextContent)
		require.True(t, ok, "error results carry text content")
		sb.WriteString(text.Text)
	}
	return sb.String()
}

func listedNames(t *testing.T, s *sdk.ClientSession) []string {
	t.Helper()
	res, err := s.ListTools(context.Background(), nil)
	require.NoError(t, err)
	names := make([]string, 0, len(res.Tools))
	for _, tool := range res.Tools {
		names = append(names, tool.Name)
	}
	return names
}

func TestServer_ToolsListIncludesSchemas(t *testing.T) {
	session := connect(t, []mcp.Tool{echoTool("echo", false, nil)}, mcp.Options{Logger: discardLogger()})

	res, err := session.ListTools(context.Background(), nil)

	require.NoError(t, err)
	require.Len(t, res.Tools, 1)
	tool := res.Tools[0]
	assert.Equal(t, "echo", tool.Name)
	assert.Equal(t, "echoes the text argument", tool.Description)
	in, err := json.Marshal(tool.InputSchema)
	require.NoError(t, err)
	assert.JSONEq(t, echoInput, string(in))
	out, err := json.Marshal(tool.OutputSchema)
	require.NoError(t, err)
	assert.JSONEq(t, echoOutput, string(out))
}

func TestServer_InvalidArgumentsReturnsValidationError(t *testing.T) {
	cwd, err := os.Getwd()
	require.NoError(t, err)
	tests := []struct {
		name string
		args map[string]any
	}{
		{"wrong type", map[string]any{"text": 5}},
		{"missing required property", map[string]any{}},
		{"additional property", map[string]any{"text": "x", "extra": true}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			var calls atomic.Int32
			session := connect(t, []mcp.Tool{echoTool("echo", false, &calls)}, mcp.Options{Logger: discardLogger()})

			res, callErr := session.CallTool(context.Background(), &sdk.CallToolParams{Name: "echo", Arguments: tt.args})

			require.NoError(t, callErr, "a validation failure is a tool result, not a protocol error")
			require.NotNil(t, res)
			assert.True(t, res.IsError)
			text := resultText(t, res)
			assert.NotEmpty(t, text)
			assert.Contains(t, strings.ToLower(text), "text", "the message names the offending property")
			assert.NotContains(t, text, "goroutine")
			assert.NotContains(t, text, ".go:")
			assert.NotContains(t, text, cwd)
			assert.Zero(t, calls.Load(), "the handler must not run on invalid input")
		})
	}
}

func TestServer_HandlerErrorIsGenericAndLogged(t *testing.T) {
	logs := &syncBuffer{}
	failing := echoTool("failing", false, nil)
	failing.Handler = func(context.Context, json.RawMessage) (any, error) {
		return nil, errors.New("connect to db at /srv/private/store.go:42 password=hunter2 failed")
	}
	session := connect(t, []mcp.Tool{failing}, mcp.Options{Logger: slog.New(slog.NewTextHandler(logs, nil))})

	res, err := session.CallTool(context.Background(), &sdk.CallToolParams{Name: "failing", Arguments: map[string]any{"text": "x"}})

	require.NoError(t, err)
	assert.True(t, res.IsError)
	text := resultText(t, res)
	assert.NotEmpty(t, text)
	assert.NotContains(t, text, "hunter2")
	assert.NotContains(t, text, "/srv/private")
	assert.NotContains(t, text, "store.go")
	assert.Contains(t, logs.String(), "hunter2", "the cause is logged on the server side")
}

func TestServer_ReadOnlyOmitsWriteTools(t *testing.T) {
	var writeCalls atomic.Int32
	tools := []mcp.Tool{echoTool("read_tool", false, nil), echoTool("write_tool", true, &writeCalls)}

	t.Run("read-only", func(t *testing.T) {
		session := connect(t, tools, mcp.Options{ReadOnly: true, Logger: discardLogger()})

		assert.ElementsMatch(t, []string{"read_tool"}, listedNames(t, session))
		res, err := session.CallTool(context.Background(), &sdk.CallToolParams{Name: "write_tool", Arguments: map[string]any{"text": "x"}})
		assert.True(t, err != nil || (res != nil && res.IsError), "calling an unregistered write tool must fail")
		assert.Zero(t, writeCalls.Load())
	})
	t.Run("read-write", func(t *testing.T) {
		session := connect(t, tools, mcp.Options{Logger: discardLogger()})

		assert.ElementsMatch(t, []string{"read_tool", "write_tool"}, listedNames(t, session))
	})
}

func TestServer_HandlerPanicIsRecovered(t *testing.T) {
	panicking := echoTool("panicking", false, nil)
	panicking.Handler = func(context.Context, json.RawMessage) (any, error) {
		panic("boom in handler")
	}
	session := connect(t, []mcp.Tool{panicking, echoTool("echo", false, nil)}, mcp.Options{Logger: discardLogger()})

	res, err := session.CallTool(context.Background(), &sdk.CallToolParams{Name: "panicking", Arguments: map[string]any{"text": "x"}})

	require.NoError(t, err)
	assert.True(t, res.IsError)
	assert.NotContains(t, resultText(t, res), "goroutine")

	// EN: The server keeps serving after the recovered panic.
	// RU: Сервер продолжает обслуживать запросы после перехваченной паники.
	next, err := session.CallTool(context.Background(), &sdk.CallToolParams{Name: "echo", Arguments: map[string]any{"text": "still alive"}})
	require.NoError(t, err)
	assert.False(t, next.IsError)
}

func TestServe_ReturnsNilWhenClientCloses(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	srv := mcp.NewServer([]mcp.Tool{echoTool("echo", false, nil)}, mcp.Options{Logger: discardLogger()})
	serverSide, clientSide := sdk.NewInMemoryTransports()
	served := make(chan error, 1)
	go func() { served <- mcp.Serve(ctx, srv, serverSide) }()

	type connection struct {
		session *sdk.ClientSession
		err     error
	}
	connected := make(chan connection, 1)
	go func() {
		client := sdk.NewClient(&sdk.Implementation{Name: "test-client", Version: "0"}, nil)
		session, err := client.Connect(ctx, clientSide, nil)
		connected <- connection{session, err}
	}()
	select {
	case serveErr := <-served:
		t.Fatalf("Serve returned before the client connected: %v", serveErr)
	case c := <-connected:
		require.NoError(t, c.err)
		require.NoError(t, c.session.Close())
	case <-ctx.Done():
		t.Fatal("the client did not connect before the deadline")
	}

	select {
	case serveErr := <-served:
		assert.NoError(t, serveErr)
	case <-ctx.Done():
		t.Fatal("Serve did not return after the client closed the transport")
	}
}
