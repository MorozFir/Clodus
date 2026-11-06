package free_test

import (
	"context"
	"log/slog"
	"net/http"
	"net/url"
	"runtime"
	"sync/atomic"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/providers/free"
)

// EN: promptBound is the time an adapter may take to return after its context ends.
// RU: promptBound - время, за которое адаптер должен вернуться после завершения контекста.
const promptBound = 2 * time.Second

// EN: Descriptors carry the ids, classes, credential needs and the free cost model of the decision report.
// RU: Описания содержат id, классы, потребность в ключе и бесплатную модель стоимости из отчета о решении.
func TestContract_DescriptorsMatchDecisionReport(t *testing.T) {
	tests := []struct {
		id         string
		classes    []provider.Class
		needsKey   bool
		credential string
	}{
		{id: "arxiv", classes: []provider.Class{provider.ClassPaper}},
		{id: "deepwiki", classes: []provider.Class{provider.ClassDocs, provider.ClassCode}},
		{id: "context7", classes: []provider.Class{provider.ClassDocs}, needsKey: true, credential: "context7-api-key"},
		{id: "github-search", classes: []provider.Class{provider.ClassCode}, credential: "github-token"},
	}
	built := map[string]provider.Provider{}
	for _, c := range adapterCases() {
		built[c.id] = c.build("http://127.0.0.1:1")
	}
	for _, tt := range tests {
		t.Run(tt.id, func(t *testing.T) {
			require.Contains(t, built, tt.id)

			d := built[tt.id].Descriptor()

			assert.Equal(t, tt.id, d.ID)
			assert.ElementsMatch(t, tt.classes, d.Classes)
			assert.Equal(t, tt.needsKey, d.RequiresCredential)
			assert.Equal(t, tt.credential, d.Credential)
			assert.Equal(t, provider.CostFree, d.Cost.Kind)
			assert.Zero(t, d.Cost.PerCallUSD)
		})
	}
}

// EN: Recorded responses give items with an absolute URL, a title and the descriptor id as provider.
// RU: Записанные ответы дают элементы с абсолютным URL, заголовком и id из описания в поле провайдера.
func TestContract_ItemsHaveURLTitleProvider(t *testing.T) {
	for _, rc := range newRecorded(t) {
		t.Run(rc.id, func(t *testing.T) {
			resp, err := rc.p.Search(context.Background(), rc.q)

			require.NoError(t, err)
			require.NotEmpty(t, resp.Items)
			for _, it := range resp.Items {
				u, perr := url.Parse(it.URL)
				require.NoError(t, perr, it.URL)
				assert.True(t, u.IsAbs() && u.Host != "", "absolute URL expected: %q", it.URL)
				assert.NotEmpty(t, it.Title, it.URL)
				assert.Equal(t, rc.p.Descriptor().ID, it.Provider)
			}
		})
	}
}

// EN: cancelOutcome is what Search did under an ending context.
// RU: cancelOutcome - что сделал Search при завершающемся контексте.
type cancelOutcome struct {
	err     error
	elapsed time.Duration
	hang    *hangServer
}

const modeBefore = "before"

// EN: runCancel calls Search against a hanging server and ends the context at the chosen point; elapsed is counted from that moment.
// RU: runCancel вызывает Search против зависающего сервера и завершает контекст в выбранный момент; elapsed считается с этого момента.
func runCancel(t *testing.T, c adapterCase, mode string, deadline bool, after time.Duration, cl *http.Client) cancelOutcome {
	t.Helper()
	hangMode := mode
	if mode == modeBefore {
		hangMode = hangHeaders
	}
	h := newHangServer(t, hangMode, c.ctype, c.partial)
	p := c.build(h.srv.URL, free.WithHTTPClient(cl), free.WithLogger(slog.New(slog.DiscardHandler)))
	var endedAt atomic.Int64
	var ctx context.Context
	var cancel context.CancelFunc
	switch {
	case mode == modeBefore && deadline:
		ctx, cancel = context.WithDeadline(context.Background(), time.Now().Add(-time.Second))
		endedAt.Store(time.Now().UnixNano())
	case mode == modeBefore:
		ctx, cancel = context.WithCancel(context.Background())
		cancel()
		endedAt.Store(time.Now().UnixNano())
	case deadline:
		ctx, cancel = context.WithTimeout(context.Background(), after)
		endedAt.Store(time.Now().Add(after).UnixNano())
	default:
		ctx, cancel = context.WithCancel(context.Background())
		time.AfterFunc(after, func() {
			endedAt.Store(time.Now().UnixNano())
			cancel()
		})
	}
	defer cancel()
	_, err := p.Search(ctx, c.query("hanging query", "owner/repo"))
	return cancelOutcome{err: err, elapsed: time.Since(time.Unix(0, endedAt.Load())), hang: h}
}

var cancelModes = []string{modeBefore, hangHeaders, hangBody}

// EN: A cancelled context makes every adapter return promptly with an error that wraps context.Canceled.
// RU: Отмененный контекст заставляет каждый адаптер быстро вернуться с ошибкой, оборачивающей context.Canceled.
func TestContract_CancelledContextReturnsPromptly(t *testing.T) {
	for _, c := range adapterCases() {
		for _, mode := range cancelModes {
			t.Run(c.name+"/"+mode, func(t *testing.T) {
				cl, _ := client()

				out := runCancel(t, c, mode, false, 100*time.Millisecond, cl)

				require.Error(t, out.err)
				assert.ErrorIs(t, out.err, context.Canceled)
				assert.Less(t, out.elapsed, promptBound)
			})
		}
	}
}

// EN: A passed deadline makes every adapter return promptly with an error that wraps context.DeadlineExceeded.
// RU: Истекший срок заставляет каждый адаптер быстро вернуться с ошибкой, оборачивающей context.DeadlineExceeded.
func TestContract_DeadlineExceededReturnsPromptly(t *testing.T) {
	for _, c := range adapterCases() {
		for _, mode := range cancelModes {
			t.Run(c.name+"/"+mode, func(t *testing.T) {
				cl, _ := client()

				out := runCancel(t, c, mode, true, 100*time.Millisecond, cl)

				require.Error(t, out.err)
				assert.ErrorIs(t, out.err, context.DeadlineExceeded)
				assert.Less(t, out.elapsed, promptBound)
			})
		}
	}
}

// EN: After cancelled calls neither goroutines nor server-side connections remain once the client drops idle connections.
// RU: После отмененных вызовов не остается ни горутин, ни серверных соединений, когда клиент закрыл простаивающие соединения.
func TestContract_NoGoroutineLeakAfterCancel(t *testing.T) {
	for _, c := range adapterCases() {
		t.Run(c.name, func(t *testing.T) {
			baseline := runtime.NumGoroutine()
			cl, tr := client()
			var hangs []*hangServer
			for _, mode := range cancelModes {
				out := runCancel(t, c, mode, false, 100*time.Millisecond, cl)
				require.ErrorIs(t, out.err, context.Canceled, mode)
				hangs = append(hangs, out.hang)
			}

			tr.CloseIdleConnections()

			for _, h := range hangs {
				h.srv.CloseClientConnections()
				h.srv.Close()
			}
			assert.Eventually(t, func() bool {
				tr.CloseIdleConnections()
				return runtime.NumGoroutine() <= baseline+2
			}, 5*time.Second, 50*time.Millisecond, "goroutines: baseline %d, now %d", baseline, runtime.NumGoroutine())
			for _, h := range hangs {
				assert.Eventually(t, func() bool { return h.active.Load() <= 0 }, 3*time.Second, 25*time.Millisecond)
			}
		})
	}
}

// EN: Test values that must never be copied into a log record or an error.
// RU: Тестовые значения, которые не должны попадать в запись журнала или ошибку.
const (
	textToken = "zqmark-4f2a1c"
	libToken  = "zlibmark-91e5"
)

const failToolError = "tool-error"

func failureKinds(c adapterCase) []string {
	kinds := []string{failStatus, failReset, failGarbage}
	if c.isMCP {
		kinds = append(kinds, failToolError)
	}
	return kinds
}

// EN: runFailure calls Search against a failing server whose answers echo the request and returns the error and the captured log.
// RU: runFailure вызывает Search против падающего сервера, ответы которого повторяют запрос, и возвращает ошибку и записанный журнал.
func runFailure(t testing.TB, c adapterCase, kind, text, lib string) (*captureStore, error) {
	t.Helper()
	logger, store := newCapture()
	var base string
	if kind == failToolError {
		echo := toolReply{text: "tool failure for " + text + " " + lib, isError: true}
		fake := newMCPFake(t, map[string]toolReply{"ask_wiki_question": echo, "resolve-library-id": echo, "query-docs": echo})
		base = fake.srv.URL
	} else {
		base = newFailingServer(t, kind).URL
	}
	cl, tr := client()
	t.Cleanup(tr.CloseIdleConnections)
	p := c.build(base, free.WithLogger(logger), free.WithHTTPClient(cl), free.WithSleep(func(context.Context, time.Duration) error { return nil }))
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	_, err := p.Search(ctx, c.query(text, lib))
	return store, err
}

func forbiddenAll(text, lib string) []string {
	return append(forbiddenFor(text, lib), textToken, libToken)
}

// EN: Log records of a failing call carry the provider id and never the query text, library or credentials.
// RU: Записи журнала неудачного вызова содержат id провайдера и никогда текст запроса, библиотеку или секреты.
func TestContract_LogsNeverContainQuery(t *testing.T) {
	text, lib := textToken+" extra words", "zowner/"+libToken
	for _, c := range adapterCases() {
		for _, kind := range failureKinds(c) {
			t.Run(c.name+"/"+kind, func(t *testing.T) {
				store, _ := runFailure(t, c, kind, text, lib)

				assert.True(t, store.hasProvider(c.id), "a record with provider=%s is expected", c.id)
				assert.Empty(t, store.leaks(forbiddenAll(text, lib)...))
			})
		}
	}
}

// EN: Returned errors name the provider and never contain the query text, library, a URL built from them or credentials.
// RU: Возвращаемые ошибки называют провайдера и никогда не содержат текст запроса, библиотеку, URL из них или секреты.
func TestContract_ErrorsNeverContainQuery(t *testing.T) {
	text, lib := textToken+" extra words", "zowner/"+libToken
	for _, c := range adapterCases() {
		for _, kind := range failureKinds(c) {
			t.Run(c.name+"/"+kind, func(t *testing.T) {
				_, err := runFailure(t, c, kind, text, lib)

				require.Error(t, err)
				assert.Contains(t, err.Error(), c.id)
				if found, bad := containsAny(err.Error(), forbiddenAll(text, lib)); bad {
					assert.Failf(t, "error leaks a forbidden value", "%q found in %q", found, err.Error())
				}
				if kind == failStatus && !c.isMCP {
					assert.Contains(t, err.Error(), "500")
				}
			})
		}
	}
}

// EN: The repository or library value never reaches a log record, whatever the failure.
// RU: Значение репозитория или библиотеки не попадает в запись журнала при любом сбое.
func TestContract_LogsNeverContainRepositoryOrLibrary(t *testing.T) {
	text, lib := "plain question words", "zowner/"+libToken
	forbidden := []string{lib, libToken, url.QueryEscape(lib), url.PathEscape(lib)}
	for _, c := range adapterCases() {
		for _, kind := range failureKinds(c) {
			t.Run(c.name+"/"+kind, func(t *testing.T) {
				store, _ := runFailure(t, c, kind, text, lib)

				assert.True(t, store.hasProvider(c.id), "a record with provider=%s is expected", c.id)
				assert.Empty(t, store.leaks(forbidden...))
			})
		}
	}
}
