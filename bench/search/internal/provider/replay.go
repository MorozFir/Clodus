package provider

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strings"
)

type callKey struct{}

type callInfo struct{ candidate, question string }

// WithCall tags ctx with the candidate and question being executed; the replay transport uses it.
// RU: Помечает ctx кандидатом и вопросом; используется транспортом воспроизведения.
func WithCall(ctx context.Context, candidate, questionID string) context.Context {
	return context.WithValue(ctx, callKey{}, callInfo{candidate, questionID})
}

// ReplayTransport answers HTTP requests from recorded fixtures instead of the network.
// RU: Отвечает на HTTP-запросы из записанных фикстур вместо сети.
//
// Fixture lookup for fixtures/<candidate>/ is, in order: <question>.<suffix>.json,
// default.<suffix>.json, <question>.json, default.json, where suffix is the MCP tool name
// or the last path segment of a REST URL. A fixture holds the provider response body;
// for MCP it holds the tools/call result object.
// RU: Поиск фикстуры в fixtures/<candidate>/ идёт по порядку: <question>.<suffix>.json,
// default.<suffix>.json, <question>.json, default.json, где suffix — имя MCP-инструмента
// или последний сегмент пути REST URL. Фикстура содержит тело ответа провайдера;
// для MCP — объект результата tools/call.
type ReplayTransport struct {
	Dir string
}

// RoundTrip implements http.RoundTripper.
// RU: Реализует http.RoundTripper.
func (t ReplayTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	info, ok := req.Context().Value(callKey{}).(callInfo)
	if !ok {
		return nil, fmt.Errorf("replay: request without call info: %s", req.URL)
	}
	var body []byte
	if req.Body != nil {
		var err error
		body, err = io.ReadAll(req.Body)
		_ = req.Body.Close()
		if err != nil {
			return nil, fmt.Errorf("replay: read body: %w", err)
		}
	}
	var rpc struct {
		ID     *int            `json:"id"`
		Method string          `json:"method"`
		Params json.RawMessage `json:"params"`
	}
	if req.Method == http.MethodPost && json.Unmarshal(body, &rpc) == nil && rpc.Method != "" {
		return t.rpc(req, info, rpc.ID, rpc.Method, rpc.Params)
	}
	data, err := t.fixture(info, path.Base(req.URL.Path))
	if err != nil {
		return nil, err
	}
	return reply(req, http.StatusOK, "application/json", data), nil
}

func (t ReplayTransport) rpc(req *http.Request, info callInfo, id *int, method string, params json.RawMessage) (*http.Response, error) {
	switch method {
	case "initialize":
		return reply(req, http.StatusOK, "application/json", envelope(id, []byte(`{"protocolVersion":"2025-06-18","capabilities":{},"serverInfo":{"name":"replay","version":"0"}}`))), nil
	case "tools/call":
		var p struct {
			Name string `json:"name"`
		}
		if err := json.Unmarshal(params, &p); err != nil {
			return nil, fmt.Errorf("replay: decode tools/call params: %w", err)
		}
		data, err := t.fixture(info, p.Name)
		if err != nil {
			return nil, err
		}
		return reply(req, http.StatusOK, "application/json", envelope(id, data)), nil
	default:
		return reply(req, http.StatusAccepted, "application/json", nil), nil
	}
}

func envelope(id *int, result []byte) []byte {
	n := 0
	if id != nil {
		n = *id
	}
	return []byte(fmt.Sprintf(`{"jsonrpc":"2.0","id":%d,"result":%s}`, n, result))
}

func (t ReplayTransport) fixture(info callInfo, suffix string) ([]byte, error) {
	dir := filepath.Join(t.Dir, info.candidate)
	suffix = strings.TrimSuffix(suffix, ".json")
	for _, name := range []string{
		info.question + "." + suffix + ".json", "default." + suffix + ".json", info.question + ".json", "default.json",
	} {
		b, err := os.ReadFile(filepath.Join(dir, name)) //nolint:gosec // fixture directory is operator-provided
		if err == nil {
			return b, nil
		}
		if !os.IsNotExist(err) {
			return nil, fmt.Errorf("replay: read fixture: %w", err)
		}
	}
	return nil, fmt.Errorf("replay: no fixture for %s/%s in %s", info.candidate, info.question, dir)
}

func reply(req *http.Request, status int, contentType string, body []byte) *http.Response {
	h := http.Header{}
	h.Set("Content-Type", contentType)
	return &http.Response{
		StatusCode: status, Status: http.StatusText(status), Header: h,
		Body: io.NopCloser(bytes.NewReader(body)), ContentLength: int64(len(body)), Request: req,
	}
}
