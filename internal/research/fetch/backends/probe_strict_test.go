package backends_test

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/fetch/backends"
	"github.com/MorozFir/clodus/internal/research/provider"
)

// EN: Valid JSON without a results key is not a healthy SearXNG answer; the message names the key.
// RU: Корректный JSON без ключа results не является здоровым ответом SearXNG; сообщение называет ключ.
func TestCheck_JSONWithoutResultsKeyIsNotOK(t *testing.T) {
	t.Run("empty object", func(t *testing.T) {
		srv := newServer(t, serveJSON([]byte(`{}`)))

		h := newProvider(t, srv.URL).Check(testCtx(t))

		assert.Equal(t, backends.StatusMisconfigured, h.Status)
		assert.Contains(t, h.Message, "results")
	})
	t.Run("object with other keys", func(t *testing.T) {
		srv := newServer(t, serveJSON([]byte(`{"query":"x"}`)))

		h := newProvider(t, srv.URL).Check(testCtx(t))

		assert.Equal(t, backends.StatusMisconfigured, h.Status)
		assert.Contains(t, h.Message, "results")
	})
}

// EN: An empty or non-empty results array is a healthy answer.
// RU: Пустой или непустой массив results - здоровый ответ.
func TestCheck_EmptyResultsArrayIsOK(t *testing.T) {
	t.Run("answer without results is not ok", func(t *testing.T) {
		srv := newServer(t, serveJSON([]byte(`{}`)))

		h := newProvider(t, srv.URL).Check(testCtx(t))

		assert.NotEqual(t, backends.StatusOK, h.Status)
	})
	t.Run("empty array", func(t *testing.T) {
		srv := newServer(t, serveJSON([]byte(`{"results":[]}`)))

		h := newProvider(t, srv.URL).Check(testCtx(t))

		assert.Equal(t, backends.StatusOK, h.Status)
	})
	t.Run("non-empty array", func(t *testing.T) {
		srv := newServer(t, serveJSON(fixture(t, "search_success.json")))

		h := newProvider(t, srv.URL).Check(testCtx(t))

		assert.Equal(t, backends.StatusOK, h.Status)
	})
}

// EN: A results value that is null or not an array is not a healthy answer.
// RU: Значение results, равное null или не являющееся массивом, не является здоровым ответом.
func TestCheck_ResultsNullOrNotArrayIsNotOK(t *testing.T) {
	t.Run("null", func(t *testing.T) {
		srv := newServer(t, serveJSON([]byte(`{"results":null}`)))

		h := newProvider(t, srv.URL).Check(testCtx(t))

		assert.NotEqual(t, backends.StatusOK, h.Status)
	})
	t.Run("string", func(t *testing.T) {
		srv := newServer(t, serveJSON([]byte(`{"results":"none"}`)))

		h := newProvider(t, srv.URL).Check(testCtx(t))

		assert.NotEqual(t, backends.StatusOK, h.Status)
	})
	t.Run("object", func(t *testing.T) {
		srv := newServer(t, serveJSON([]byte(`{"results":{}}`)))

		h := newProvider(t, srv.URL).Check(testCtx(t))

		assert.NotEqual(t, backends.StatusOK, h.Status)
	})
	t.Run("number", func(t *testing.T) {
		srv := newServer(t, serveJSON([]byte(`{"results":3}`)))

		h := newProvider(t, srv.URL).Check(testCtx(t))

		assert.NotEqual(t, backends.StatusOK, h.Status)
	})
}

// EN: Search keeps accepting an answer without results as an empty result.
// RU: Search по-прежнему принимает ответ без results как пустой результат.
func TestSearch_AnswerWithoutResultsStillEmpty(t *testing.T) {
	t.Run("empty object", func(t *testing.T) {
		srv := newServer(t, serveJSON([]byte(`{}`)))

		resp, err := newProvider(t, srv.URL).Search(testCtx(t), provider.Query{Class: provider.ClassWeb, Text: "q"})

		require.NoError(t, err)
		assert.Empty(t, resp.Items)
		assert.NotEqual(t, backends.StatusOK, newProvider(t, srv.URL).Check(testCtx(t)).Status, "Check is strict where Search is tolerant")
	})
	t.Run("object with other keys", func(t *testing.T) {
		srv := newServer(t, serveJSON([]byte(`{"query":"x"}`)))

		resp, err := newProvider(t, srv.URL).Search(testCtx(t), provider.Query{Class: provider.ClassWeb, Text: "q"})

		require.NoError(t, err)
		assert.Empty(t, resp.Items)
		assert.NotEqual(t, backends.StatusOK, newProvider(t, srv.URL).Check(testCtx(t)).Status, "Check is strict where Search is tolerant")
	})
}
