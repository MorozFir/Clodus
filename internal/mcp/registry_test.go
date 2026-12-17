package mcp_test

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"testing"
	"time"

	sdk "github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/mcp"
)

func plainTool(name string, handler func(context.Context, json.RawMessage) (any, error)) mcp.Tool {
	return mcp.Tool{
		Name:        name,
		Description: "plain tool",
		Input:       json.RawMessage(`{"type":"object","properties":{"text":{"type":"string"}}}`),
		Handler:     handler,
	}
}

func TestAsTool_CollectsConstructorsIntoToolsGroup(t *testing.T) {
	var got struct {
		fx.In
		Tools []mcp.Tool `group:"clodus.mcp.tools"`
	}
	app := fx.New(
		fx.NopLogger,
		mcp.AsTool(func() mcp.Tool { return plainTool("first", nil) }),
		mcp.AsTool(func() mcp.Tool { return plainTool("second", nil) }),
		fx.Invoke(func(in struct {
			fx.In
			Tools []mcp.Tool `group:"clodus.mcp.tools"`
		},
		) {
			got.Tools = in.Tools
		}),
	)
	require.NoError(t, app.Err())

	names := make([]string, 0, len(got.Tools))
	for _, tool := range got.Tools {
		names = append(names, tool.Name)
	}
	assert.ElementsMatch(t, []string{"first", "second"}, names)
	assert.Equal(t, "clodus.mcp.tools", mcp.ToolsGroup)
}

func TestServer_ToolWithoutOutputSchemaIsListedWithoutOne(t *testing.T) {
	session := connect(t, []mcp.Tool{plainTool("bare", func(context.Context, json.RawMessage) (any, error) { return map[string]int{"n": 1}, nil })}, mcp.Options{Logger: discardLogger()})

	res, err := session.ListTools(context.Background(), nil)

	require.NoError(t, err)
	require.Len(t, res.Tools, 1)
	assert.Nil(t, res.Tools[0].OutputSchema)
	assert.NotNil(t, res.Tools[0].InputSchema)
}

func TestServer_SuccessCarriesStructuredAndTextForms(t *testing.T) {
	session := connect(t, []mcp.Tool{plainTool("bare", func(context.Context, json.RawMessage) (any, error) { return map[string]int{"n": 1}, nil })}, mcp.Options{Logger: discardLogger()})

	res, err := session.CallTool(context.Background(), &sdk.CallToolParams{Name: "bare"})

	require.NoError(t, err)
	assert.False(t, res.IsError)
	assert.JSONEq(t, `{"n":1}`, resultText(t, res))
	structured, err := json.Marshal(res.StructuredContent)
	require.NoError(t, err)
	assert.JSONEq(t, `{"n":1}`, string(structured))
}

func TestServer_UnencodableResultIsGenericError(t *testing.T) {
	session := connect(t, []mcp.Tool{plainTool("bad", func(context.Context, json.RawMessage) (any, error) { return make(chan int), nil })}, mcp.Options{Logger: discardLogger()})

	res, err := session.CallTool(context.Background(), &sdk.CallToolParams{Name: "bad"})

	require.NoError(t, err)
	assert.True(t, res.IsError)
	assert.Contains(t, resultText(t, res), "internal error")
}

func TestServer_InvalidDefinitionsAreSkippedAndLogged(t *testing.T) {
	handler := func(context.Context, json.RawMessage) (any, error) { return map[string]string{}, nil }
	noHandler := plainTool("no-handler", nil)
	badJSON := plainTool("bad-json", handler)
	badJSON.Input = json.RawMessage(`{not json`)
	notObject := plainTool("not-object", handler)
	notObject.Input = json.RawMessage(`{"type":"string"}`)
	badRef := plainTool("bad-ref", handler)
	badRef.Input = json.RawMessage(`{"type":"object","properties":{"a":{"$ref":"#/$defs/missing"}}}`)
	good := plainTool("good", handler)

	var logs bytes.Buffer
	session := connect(t, []mcp.Tool{noHandler, badJSON, notObject, badRef, good}, mcp.Options{Logger: slog.New(slog.NewTextHandler(&logs, nil))})

	assert.Equal(t, []string{"good"}, listedNames(t, session))
	for _, name := range []string{"no-handler", "bad-json", "not-object", "bad-ref"} {
		assert.Contains(t, logs.String(), name, "the skipped tool is named in the log")
	}
}

func TestServer_NilLoggerIsAccepted(t *testing.T) {
	session := connect(t, []mcp.Tool{plainTool("bare", nil), plainTool("ok", func(context.Context, json.RawMessage) (any, error) { return 1, nil })}, mcp.Options{})

	assert.Equal(t, []string{"ok"}, listedNames(t, session))
}

type failingTransport struct{ err error }

func (f failingTransport) Connect(context.Context) (sdk.Connection, error) { return nil, f.err }

func TestServe_TransportFailureIsReturned(t *testing.T) {
	cause := errors.New("transport refused")
	srv := mcp.NewServer(nil, mcp.Options{Logger: discardLogger()})

	err := mcp.Serve(context.Background(), srv, failingTransport{err: cause})

	require.Error(t, err)
	assert.Contains(t, err.Error(), "transport refused")
}

func TestServe_CancelledContextEndsWithoutError(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	srv := mcp.NewServer(nil, mcp.Options{Logger: discardLogger()})
	serverSide, clientSide := sdk.NewInMemoryTransports()
	served := make(chan error, 1)
	go func() { served <- mcp.Serve(ctx, srv, serverSide) }()
	client := sdk.NewClient(&sdk.Implementation{Name: "test-client", Version: "0"}, nil)
	session, err := client.Connect(ctx, clientSide, nil)
	require.NoError(t, err)
	t.Cleanup(func() { _ = session.Close() })

	cancel()

	select {
	case serveErr := <-served:
		assert.NoError(t, serveErr)
	case <-time.After(10 * time.Second):
		t.Fatal("Serve did not return after the context was cancelled")
	}
}
