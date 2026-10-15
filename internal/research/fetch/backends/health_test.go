package backends_test

import (
	"net/http"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/fetch/backends"
)

// EN: An instance that answers JSON is healthy.
// RU: Экземпляр, отвечающий JSON, здоров.
func TestCheck_OKWhenJSONEnabled(t *testing.T) {
	srv := newServer(t, serveJSON(fixture(t, "search_success.json")))
	p := newProvider(t, srv.URL)

	h := p.Check(testCtx(t))

	assert.Equal(t, backends.StatusOK, h.Status)
	assert.Equal(t, "ok", h.Status)
}

// EN: HTTP 403 (SearXNG answer when the json format is not allowed) is reported as misconfigured.
// RU: HTTP 403 (ответ SearXNG, когда формат json не разрешен) сообщается как misconfigured.
func TestCheck_MisconfiguredWhenJSONForbidden(t *testing.T) {
	srv := newServer(t, serveStatus(http.StatusForbidden, "forbidden"))
	p := newProvider(t, srv.URL)

	h := p.Check(testCtx(t))

	assert.Equal(t, backends.StatusMisconfigured, h.Status)
	assert.Equal(t, "misconfigured", h.Status)
}

// EN: An HTML page instead of JSON is reported as misconfigured.
// RU: HTML-страница вместо JSON сообщается как misconfigured.
func TestCheck_MisconfiguredWhenHTMLInsteadOfJSON(t *testing.T) {
	srv := newServer(t, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		_, _ = w.Write(fixture(t, "html_instead_of_json.html"))
	}))
	p := newProvider(t, srv.URL)

	h := p.Check(testCtx(t))

	assert.Equal(t, backends.StatusMisconfigured, h.Status)
}

// EN: A refused connection is reported as unreachable.
// RU: Отклоненное соединение сообщается как unreachable.
func TestCheck_UnreachableWhenConnectionRefused(t *testing.T) {
	p := newProvider(t, closedURL(t))

	h := p.Check(testCtx(t))

	assert.Equal(t, backends.StatusUnreachable, h.Status)
	assert.Equal(t, "unreachable", h.Status)
	assert.NotEmpty(t, h.Message)
}

// EN: A server error is reported as error, not as misconfiguration.
// RU: Ошибка сервера сообщается как error, а не как неверная настройка.
func TestCheck_ErrorWhenServerFails(t *testing.T) {
	srv := newServer(t, serveStatus(http.StatusInternalServerError, "boom-body-marker"))
	p := newProvider(t, srv.URL)

	h := p.Check(testCtx(t))

	assert.Equal(t, backends.StatusError, h.Status)
	assert.NotContains(t, h.Message, "boom-body-marker")
}

// EN: The misconfiguration message names the setting to change (search.formats) and the json value, and does not echo the response body.
// RU: Сообщение о неверной настройке называет параметр (search.formats) и значение json и не повторяет тело ответа.
func TestCheck_MessageIsActionable(t *testing.T) {
	srv := newServer(t, serveStatus(http.StatusForbidden, "secret-body-marker"))
	p := newProvider(t, srv.URL)

	h := p.Check(testCtx(t))

	require.Equal(t, backends.StatusMisconfigured, h.Status)
	assert.Contains(t, h.Message, "search.formats")
	assert.Contains(t, strings.ToLower(h.Message), "json")
	assert.NotContains(t, h.Message, "secret-body-marker")
}
