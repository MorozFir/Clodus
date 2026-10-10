package tools_test

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math/rand"
	"strings"
	"sync/atomic"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/testutil"
)

const (
	modeFirstServes = iota
	modeFallback
	modeAllFail
)

// EN: For any query and any provider outcome, the JSON printed by the CLI equals the JSON of the MCP result for the same input;
// EN: when every provider fails, the CLI error carries the text of the MCP error result.
// RU: Для любого запроса и любого исхода провайдеров JSON, напечатанный CLI, равен JSON результата MCP для того же входа;
// RU: когда все провайдеры терпят неудачу, ошибка CLI содержит текст результата-ошибки MCP.
func TestCLI_PropertyJSONEqualsMCPResultForAnyQueryAndOutcome(t *testing.T) {
	var mode, count atomic.Int32
	first := fakeFor("a").Do(func(ctx context.Context, q provider.Query) (provider.Response, error) {
		if mode.Load() == modeFirstServes {
			return testutil.Succeed("a", int(count.Load()))(ctx, q)
		}
		return provider.Response{}, errors.New("down")
	})
	second := fakeFor("b").Do(func(ctx context.Context, q provider.Query) (provider.Response, error) {
		if mode.Load() == modeAllFail {
			return provider.Response{}, nil
		}
		return testutil.Succeed("b", int(count.Load()))(ctx, q)
	})
	h := newHarness(t, harnessOptions{providers: asProviders(first, second)})
	session := h.connect(t)
	rng := rand.New(rand.NewSource(20261014))
	const alphabet = "abcXYZ 0123456789\"'\\/<>&-_.,;:()[]é日🚀"
	runes := []rune(alphabet)
	cliNames := map[provider.Class]string{
		provider.ClassWeb: "web-search", provider.ClassDocs: "docs-search", provider.ClassCode: "code-search", provider.ClassPaper: "paper-search",
	}
	for iteration := range 40 {
		class := allClasses[rng.Intn(len(allClasses))]
		mode.Store(int32(rng.Intn(3)))
		count.Store(int32(1 + rng.Intn(5)))
		var query strings.Builder
		query.WriteByte('q')
		for range rng.Intn(40) {
			query.WriteRune(runes[rng.Intn(len(runes))])
		}
		label := fmt.Sprintf("iteration %d class %s mode %d query %q", iteration, class, mode.Load(), query.String())

		stdout, _, cliErr := runCLI(t, h, cliNames[class], "--json", "--", query.String())
		res := callTool(t, session, toolNames[class], map[string]any{"query": query.String()})

		if mode.Load() == modeAllFail {
			require.Error(t, cliErr, label)
			assert.True(t, res.IsError, label)
			assert.Contains(t, cliErr.Error(), resultText(t, res), label)
			assert.Empty(t, stdout, label)
			continue
		}
		require.NoError(t, cliErr, label)
		mcpJSON, err := json.Marshal(structured(t, res))
		require.NoError(t, err, label)
		assert.JSONEq(t, string(mcpJSON), stdout, label)
	}
}
