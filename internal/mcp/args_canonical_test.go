package mcp_test

import (
	"bytes"
	"context"
	"encoding/json"
	"sync"
	"testing"

	sdk "github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/mcp"
)

// EN: recordingTool stores the raw arguments of every call it handles.
// RU: recordingTool сохраняет сырые аргументы каждого обработанного вызова.
type recordingTool struct {
	mu    sync.Mutex
	calls []json.RawMessage
}

func (r *recordingTool) tool() mcp.Tool {
	tool := plainTool("record", func(_ context.Context, args json.RawMessage) (any, error) {
		r.mu.Lock()
		defer r.mu.Unlock()
		r.calls = append(r.calls, append(json.RawMessage(nil), args...))
		return map[string]string{"ok": "yes"}, nil
	})
	// EN: The schema accepts extra properties, so only the duplicate and case checks can reject the documents below.
	// RU: Схема допускает лишние свойства, поэтому документы ниже могут отклонить только проверки дубликатов и регистра.
	tool.Input = json.RawMessage(`{"type":"object","properties":{"text":{"type":"string"}}}`)
	return tool
}

func (r *recordingTool) received() []json.RawMessage {
	r.mu.Lock()
	defer r.mu.Unlock()
	return append([]json.RawMessage(nil), r.calls...)
}

func callRaw(t *testing.T, session *sdk.ClientSession, raw string) *sdk.CallToolResult {
	t.Helper()
	res, err := session.CallTool(context.Background(), &sdk.CallToolParams{Name: "record", Arguments: json.RawMessage(raw)})
	require.NoError(t, err, "a validation failure is a tool result, not a protocol error")
	require.NotNil(t, res)
	return res
}

func TestServer_DuplicateKeysRejected(t *testing.T) {
	tests := []struct {
		name string
		raw  string
	}{
		{"top level", `{"text":"first","text":"second"}`},
		{"nested object", `{"text":"x","nested":{"k":1,"k":2}}`},
		{"inside an array", `{"text":"x","list":[{"k":1},{"a":1,"a":2}]}`},
		{"same value repeated", `{"text":"x","text":"x"}`},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			rec := &recordingTool{}
			session := connect(t, []mcp.Tool{rec.tool()}, mcp.Options{Logger: discardLogger()})

			res := callRaw(t, session, tt.raw)

			assert.True(t, res.IsError)
			text := resultText(t, res)
			assert.Contains(t, text, "invalid arguments", "the result carries a validation message")
			assert.Contains(t, text, "duplicate", "the message names the problem")
			assert.Empty(t, rec.received(), "the handler is not called")
		})
	}
}

func TestServer_CaseCollidingKeysRejected(t *testing.T) {
	tests := []struct {
		name string
		raw  string
	}{
		{"top level", `{"text":"lower","TEXT":"upper"}`},
		{"mixed case", `{"Text":"a","text":"b"}`},
		{"nested object", `{"text":"x","nested":{"k":1,"K":2}}`},
		{"inside an array", `{"list":[{"a":1,"A":2}]}`},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			rec := &recordingTool{}
			session := connect(t, []mcp.Tool{rec.tool()}, mcp.Options{Logger: discardLogger()})

			res := callRaw(t, session, tt.raw)

			assert.True(t, res.IsError)
			assert.Contains(t, resultText(t, res), "invalid arguments")
			assert.Empty(t, rec.received(), "the handler is not called")
		})
	}
}

func TestServer_HandlerReceivesValidatedValue(t *testing.T) {
	t.Run("valid document arrives unchanged in value and compact in form", func(t *testing.T) {
		raw := `{
			"text": "h\u00e9llo  world",
			"texts": "similar name",
			"big": 9007199254740993,
			"ratio": 0.5,
			"flag": true,
			"nothing": null,
			"nested": {"list": [1, 2, {"deep": "x"}], "k": 1, "kk": 2, "other": {}}
		}`
		rec := &recordingTool{}
		session := connect(t, []mcp.Tool{rec.tool()}, mcp.Options{Logger: discardLogger()})

		res := callRaw(t, session, raw)

		require.False(t, res.IsError, resultText(t, res))
		got := rec.received()
		require.Len(t, got, 1)
		assert.JSONEq(t, raw, string(got[0]), "the handler gets the same value that was validated")
		assert.Contains(t, string(got[0]), "9007199254740993", "numbers survive the re-encoding without loss")
		var compacted bytes.Buffer
		require.NoError(t, json.Compact(&compacted, got[0]))
		assert.Equal(t, compacted.String(), string(got[0]), "the handler gets the compact re-encoding of the validated document")
	})
	t.Run("the handler never sees a value the schema did not validate", func(t *testing.T) {
		// EN: The schema allows mode "safe" only. A validator that ignores the key MODE and a handler that matches
		// EN: keys without case would disagree about the document below.
		// RU: Схема допускает только mode "safe". Проверка, игнорирующая ключ MODE, и обработчик, сопоставляющий
		// RU: ключи без учета регистра, по-разному понимали бы документ ниже.
		var mu sync.Mutex
		var seen []string
		tool := plainTool("modal", func(_ context.Context, args json.RawMessage) (any, error) {
			var in struct {
				Mode string `json:"mode"`
			}
			if err := json.Unmarshal(args, &in); err != nil {
				return nil, err
			}
			mu.Lock()
			defer mu.Unlock()
			seen = append(seen, in.Mode)
			return map[string]string{"mode": in.Mode}, nil
		})
		tool.Input = json.RawMessage(`{"type":"object","properties":{"mode":{"type":"string","enum":["safe"]}}}`)
		session := connect(t, []mcp.Tool{tool}, mcp.Options{Logger: discardLogger()})

		res, err := session.CallTool(context.Background(), &sdk.CallToolParams{Name: "modal", Arguments: json.RawMessage(`{"mode":"safe","MODE":"unsafe"}`)})

		require.NoError(t, err)
		assert.True(t, res.IsError, "an ambiguous document is rejected")
		mu.Lock()
		defer mu.Unlock()
		assert.NotContains(t, seen, "unsafe", "the handler must not receive a value that was never validated")
	})
}
