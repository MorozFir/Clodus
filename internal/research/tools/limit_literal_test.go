package tools_test

import (
	"encoding/json"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// EN: A limit literal that the input schema accepts as an integer (5.0, 1e1) must reach the provider as that integer or
// EN: be rejected with a validation message; it must never end as the generic internal error.
// RU: Литерал limit, который входная схема принимает как целое (5.0, 1e1), должен дойти до провайдера этим целым либо
// RU: быть отклонен сообщением о проверке; общей внутренней ошибкой он завершаться не должен.
func TestSearch_WholeNumberLimitLiteralIsConsistent(t *testing.T) {
	tests := []struct {
		name    string
		literal string
		want    int
	}{
		{"fraction zero", "5.0", 5},
		{"exponent", "1e1", 10},
		{"plain integer", "7", 7},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			fake := fakeFor("a")
			h := newHarness(t, harnessOptions{providers: asProviders(fake)})
			session := h.connect(t)

			res := callTool(t, session, "research_web_search", json.RawMessage(`{"query":"go","limit":`+tt.literal+`}`))

			text := resultText(t, res)
			assert.NotContains(t, text, "internal error", "a schema-valid call does not end as an internal error")
			if res.IsError {
				assert.Contains(t, text, "invalid arguments", "a rejection is a validation message")
				assert.Zero(t, fake.Calls())
				return
			}
			require.Equal(t, 1, fake.Calls())
			assert.Equal(t, tt.want, fake.Queries()[0].Limit, "the validated value is the decoded value")
		})
	}
}
