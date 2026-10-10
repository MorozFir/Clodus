package mcp_test

import (
	"context"
	"encoding/json"
	"log/slog"
	"math"
	"testing"

	sdk "github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/mcp"
)

func TestServer_EncodeFailureIsLogged(t *testing.T) {
	tests := []struct {
		name      string
		value     any
		wantInLog string
	}{
		{"channel", make(chan int), "unsupported type"},
		{"not a number", map[string]float64{"v": math.NaN()}, "unsupported value"},
		{"function", func() {}, "unsupported type"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			logs := &syncBuffer{}
			tool := plainTool("encode-me", func(context.Context, json.RawMessage) (any, error) { return tt.value, nil })
			session := connect(t, []mcp.Tool{tool}, mcp.Options{Logger: slog.New(slog.NewTextHandler(logs, nil))})

			res, err := session.CallTool(context.Background(), &sdk.CallToolParams{Name: "encode-me", Arguments: map[string]any{}})

			require.NoError(t, err)
			assert.True(t, res.IsError)
			assert.Equal(t, genericInternalText, resultText(t, res), "the client sees the generic text only")
			logged := logs.String()
			assert.Contains(t, logged, "level=ERROR")
			assert.Contains(t, logged, "encode-me", "the log entry names the tool")
			assert.Contains(t, logged, tt.wantInLog, "the log entry carries the encoding error")
		})
	}
}
