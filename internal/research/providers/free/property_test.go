package free_test

import (
	"context"
	"fmt"
	"math/rand"
	"net/url"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

const alphabet = "abc XYZ-_.:/&=%+é語#?"

func randomSuffix(r *rand.Rand) string {
	n := r.Intn(12)
	out := make([]rune, 0, n)
	runes := []rune(alphabet)
	for range n {
		out = append(out, runes[r.Intn(len(runes))])
	}
	return string(out)
}

// EN: For any query text, library and failure kind, every log record and returned error of every adapter does not contain
// EN: the query text, the library value or a URL built from them.
// RU: Для любого текста запроса, библиотеки и вида сбоя ни одна запись журнала и ни одна ошибка любого адаптера не содержит
// RU: текст запроса, значение библиотеки или URL, построенный из них.
func TestProperty_NoQueryContentInLogsOrErrors(t *testing.T) {
	r := rand.New(rand.NewSource(20261016))
	for _, c := range adapterCases() {
		for _, kind := range failureKinds(c) {
			for i := range 6 {
				tok := fmt.Sprintf("pq%08x", r.Uint32())
				ltok := fmt.Sprintf("pl%08x", r.Uint32())
				text := tok + randomSuffix(r)
				lib := "own" + fmt.Sprint(i) + "/" + ltok + randomSuffix(r)
				// EN: DeepWiki skips any other form before the call, so only a repository reaches the failure.
				// RU: DeepWiki пропускает любую другую форму до вызова, поэтому до сбоя доходит только репозиторий.
				if c.id == "deepwiki" {
					lib = "own" + fmt.Sprint(i) + "/" + ltok
				}
				t.Run(fmt.Sprintf("%s/%s/%d", c.name, kind, i), func(t *testing.T) {
					store, err := runFailure(t, c, kind, text, lib)

					require.Error(t, err)
					forbidden := append(forbiddenFor(text, lib), tok, ltok, url.QueryEscape(tok), url.QueryEscape(ltok))
					if found, bad := containsAny(err.Error(), forbidden); bad {
						assert.Failf(t, "error leaks a forbidden value", "%q found in %q", found, err.Error())
					}
					assert.Empty(t, store.leaks(forbidden...))
					assert.True(t, store.hasProvider(c.id))
				})
			}
		}
	}
}

// EN: For any adapter and any end point of the context (before the call, while waiting for headers, while reading the body),
// EN: Search returns within a fixed bound after the end with an error that wraps the context error.
// RU: Для любого адаптера и любого момента завершения контекста (до вызова, при ожидании заголовков, при чтении тела)
// RU: Search возвращается за фиксированное время после завершения с ошибкой, оборачивающей ошибку контекста.
func TestProperty_ContextEndReturnsPromptlyWithContextError(t *testing.T) {
	r := rand.New(rand.NewSource(20261017))
	for _, c := range adapterCases() {
		for i := range 6 {
			mode := cancelModes[r.Intn(len(cancelModes))]
			deadline := r.Intn(2) == 0
			after := time.Duration(r.Intn(150)) * time.Millisecond
			t.Run(fmt.Sprintf("%s/%d-%s-deadline=%t-%s", c.name, i, mode, deadline, after), func(t *testing.T) {
				cl, tr := client()
				t.Cleanup(tr.CloseIdleConnections)

				out := runCancel(t, c, mode, deadline, after, cl)

				require.Error(t, out.err)
				want := context.Canceled
				if deadline {
					want = context.DeadlineExceeded
				}
				assert.ErrorIs(t, out.err, want)
				assert.Less(t, out.elapsed, promptBound)
			})
		}
	}
}

// EN: For any recorded response and any limit, an adapter returns only items with a non-empty URL and its own provider id,
// EN: and at most Query.Limit items when the limit is positive.
// RU: Для любого записанного ответа и любого лимита адаптер возвращает только элементы с непустым URL и собственным id
// RU: провайдера, и не более Query.Limit элементов при положительном лимите.
func TestProperty_RecordedItemsAreWellFormedAndLimited(t *testing.T) {
	r := rand.New(rand.NewSource(20261018))
	for _, rc := range newRecorded(t) {
		for i := range 8 {
			limit := r.Intn(7)
			t.Run(fmt.Sprintf("%s/%d-limit=%d", rc.id, i, limit), func(t *testing.T) {
				q := rc.q
				q.Limit = limit

				resp, err := rc.p.Search(context.Background(), q)

				require.NoError(t, err)
				require.NotEmpty(t, resp.Items)
				if limit > 0 {
					assert.LessOrEqual(t, len(resp.Items), limit)
				}
				for _, it := range resp.Items {
					assert.NotEmpty(t, it.URL)
					assert.Equal(t, rc.id, it.Provider)
				}
			})
		}
	}
}
