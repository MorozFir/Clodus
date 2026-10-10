package mcp_test

import (
	"context"
	"encoding/json"
	"sync"
	"testing"

	sdk "github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/mcp"
)

// EN: Keys that encoding/json matches to one struct field (Unicode simple case folding, for example s / S / U+017F and
// EN: k / K / U+212A) are ambiguous: the document is rejected and the handler is not called; keys that only resemble each
// EN: other stay accepted.
// RU: Ключи, которые encoding/json сопоставляет с одним полем структуры (простое сворачивание регистра Unicode, например
// RU: s / S / U+017F и k / K / U+212A), неоднозначны: документ отклоняется, обработчик не вызывается; ключи, лишь
// RU: похожие друг на друга, по-прежнему принимаются.
func TestServer_UnicodeFoldCollidingKeysRejected(t *testing.T) {
	tests := []struct {
		name   string
		raw    string
		reject bool
	}{
		{"long s without a partner", `{"text":"a","\u017fext":"b"}`, false},
		{"long s inside the name", `{"session":"a","\u017fession":"b"}`, true},
		{"kelvin sign against k", `{"k":"a","K":"b"}`, true},
		{"k against upper k", `{"text":"x","nested":{"k":1,"K":2}}`, true},
		{"kelvin sign nested", `{"text":"x","nested":{"k":1,"K":2}}`, true},
		{"kelvin sign inside an array", `{"list":[{"a":1},{"k":1,"K":2}]}`, true},
		{"final sigma against sigma", `{"text":"x","\u03c3":1,"\u03c2":2}`, true},
		{"micro sign against mu", `{"text":"x","\u00b5":1,"\u03bc":2}`, true},
		{"curly beta against beta", `{"text":"x","\u03b2":1,"\u03d0":2}`, true},
		{"three-way orbit", `{"text":"x","nested":{"Ǆ":1,"ǅ":2}}`, true},
		{"similar names stay distinct", `{"text":"a","texts":"b","session":"c","sessions":"d"}`, false},
		{"dotless i is not an i", `{"text":"a","i":1,"ı":2}`, false},
		{"sharp s is not ss", `{"text":"a","ss":1,"ß":2}`, false},
		{"accented letter is not its base", `{"text":"a","e":1,"é":2}`, false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			rec := &recordingTool{}
			session := connect(t, []mcp.Tool{rec.tool()}, mcp.Options{Logger: discardLogger()})

			res := callRaw(t, session, tt.raw)

			if tt.reject {
				assert.True(t, res.IsError, "keys that fold to one name are rejected")
				assert.Contains(t, resultText(t, res), "invalid arguments")
				assert.Empty(t, rec.received(), "the handler is not called")
				return
			}
			assert.False(t, res.IsError, resultText(t, res))
			assert.Len(t, rec.received(), 1, "the handler is called once")
		})
	}
}

// EN: The handler must never see a value the schema did not validate, also when the shadowing key differs from the
// EN: validated key by a Unicode case fold only.
// RU: Обработчик не должен видеть значение, которое схема не проверяла, и когда затеняющий ключ отличается от
// RU: проверенного только сворачиванием регистра Unicode.
func TestServer_HandlerNeverSeesUnvalidatedValueUnderUnicodeFold(t *testing.T) {
	var mu sync.Mutex
	var seen []string
	tool := plainTool("modal", func(_ context.Context, args json.RawMessage) (any, error) {
		var in struct {
			Session string `json:"session"`
		}
		if err := json.Unmarshal(args, &in); err != nil {
			return nil, err
		}
		mu.Lock()
		defer mu.Unlock()
		seen = append(seen, in.Session)
		return map[string]string{"session": in.Session}, nil
	})
	tool.Input = json.RawMessage(`{"type":"object","properties":{"session":{"type":"string","enum":["safe"]}}}`)
	session := connect(t, []mcp.Tool{tool}, mcp.Options{Logger: discardLogger()})

	res, err := session.CallTool(context.Background(), &sdk.CallToolParams{
		Name:      "modal",
		Arguments: json.RawMessage(`{"session":"safe","\u017fession":"unsafe"}`),
	})

	require.NoError(t, err)
	assert.True(t, res.IsError, "an ambiguous document is rejected")
	mu.Lock()
	defer mu.Unlock()
	assert.NotContains(t, seen, "unsafe", "the handler must not receive a value that was never validated")
}
