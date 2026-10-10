package mcp_test

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"testing"

	sdk "github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/mcp"
)

const genericInternalText = "internal error: the tool failed, details are in the server log"

func failingTool(name string, handler func(context.Context, json.RawMessage) (any, error)) mcp.Tool {
	return plainTool(name, handler)
}

func TestServer_ToolErrorIsSurfacedWithIsError(t *testing.T) {
	logs := &syncBuffer{}
	const message = "all providers failed: a: error; b: timeout"
	tool := failingTool("route", func(context.Context, json.RawMessage) (any, error) {
		return nil, mcp.NewToolError(message)
	})
	session := connect(t, []mcp.Tool{tool}, mcp.Options{Logger: slog.New(slog.NewTextHandler(logs, nil))})

	res, err := session.CallTool(context.Background(), &sdk.CallToolParams{Name: "route", Arguments: map[string]any{}})

	require.NoError(t, err, "a tool error is a tool result, not a protocol error")
	require.NotNil(t, res)
	assert.True(t, res.IsError)
	assert.Equal(t, message, resultText(t, res), "the text is exactly the message of the error")
	assert.NotContains(t, logs.String(), "level=ERROR", "an expected tool error is not logged at error level")
}

func TestServer_WrappedToolErrorIsSurfaced(t *testing.T) {
	tool := failingTool("route", func(context.Context, json.RawMessage) (any, error) {
		return nil, fmt.Errorf("route query: %w", mcp.NewToolError("no provider for class web"))
	})
	session := connect(t, []mcp.Tool{tool}, mcp.Options{Logger: discardLogger()})

	res, err := session.CallTool(context.Background(), &sdk.CallToolParams{Name: "route", Arguments: map[string]any{}})

	require.NoError(t, err)
	assert.True(t, res.IsError)
	assert.Equal(t, "no provider for class web", resultText(t, res), "only the text of the tool error is shown, not the wrapping context")
}

func TestServer_OtherErrorsStayMasked(t *testing.T) {
	cwdLike := "/srv/private/store.go:42 password=hunter2"
	tests := []struct {
		name    string
		handler func(context.Context, json.RawMessage) (any, error)
		surface string
	}{
		{"tool error", func(context.Context, json.RawMessage) (any, error) { return nil, mcp.NewToolError("visible") }, "visible"},
		{"plain error", func(context.Context, json.RawMessage) (any, error) { return nil, errors.New(cwdLike) }, genericInternalText},
		{"wrapped plain error", func(context.Context, json.RawMessage) (any, error) {
			return nil, fmt.Errorf("outer: %w", errors.New(cwdLike))
		}, genericInternalText},
		{"error whose text equals a tool error text", func(context.Context, json.RawMessage) (any, error) {
			return nil, errors.New(mcp.NewToolError("visible").Error())
		}, genericInternalText},
		{"panic with a string", func(context.Context, json.RawMessage) (any, error) { panic(cwdLike) }, genericInternalText},
		{"panic with a tool error", func(context.Context, json.RawMessage) (any, error) { panic(mcp.NewToolError("visible")) }, genericInternalText},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			logs := &syncBuffer{}
			session := connect(t, []mcp.Tool{failingTool("t", tt.handler)}, mcp.Options{Logger: slog.New(slog.NewTextHandler(logs, nil))})

			res, err := session.CallTool(context.Background(), &sdk.CallToolParams{Name: "t", Arguments: map[string]any{}})

			require.NoError(t, err)
			assert.True(t, res.IsError)
			text := resultText(t, res)
			assert.Equal(t, tt.surface, text)
			assert.False(t, strings.Contains(text, "hunter2") || strings.Contains(text, "store.go"), "no cause, path or secret in %q", text)
			if tt.surface == genericInternalText {
				assert.Contains(t, logs.String(), "level=ERROR", "the masked failure is logged on the server side")
			}
		})
	}
}
