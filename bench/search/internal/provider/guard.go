package provider

import (
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"sort"
	"strings"
	"sync"
	"time"
)

// RequestsFile is the name of the request log inside a run directory.
// RU: Имя журнала запросов внутри каталога запуска.
const RequestsFile = "requests.jsonl"

// SchemaRequest identifies the request log record layout.
// RU: Идентификатор формата записи журнала запросов.
const SchemaRequest = "bench-request/v1"

// paidHosts are host suffixes of paid or hosted-free-tier services that must never be called.
// RU: Суффиксы хостов платных и размещённых сервисов, которые вызывать нельзя.
var paidHosts = []string{
	"tavily.com", "exa.ai", "search.brave.com", "perplexity.ai", "serper.dev", "jina.ai",
	"firecrawl.dev", "semanticscholar.org",
}

// IsPaidHost reports whether host belongs to a service outside the free scope.
// RU: Сообщает, относится ли хост к сервису вне бесплатного набора.
func IsPaidHost(host string) bool {
	host = strings.ToLower(strings.TrimSuffix(host, "."))
	for _, s := range paidHosts {
		if host == s || strings.HasSuffix(host, "."+s) {
			return true
		}
	}
	return false
}

// Request is one logged outgoing call; the query string is never stored because it may carry keys.
// RU: Один записанный исходящий вызов; строка запроса не сохраняется, так как может содержать ключи.
type Request struct {
	Schema     string    `json:"schema"`
	At         time.Time `json:"at"`
	Candidate  string    `json:"candidate"`
	QuestionID string    `json:"question_id"`
	Method     string    `json:"method"`
	Host       string    `json:"host"`
	Path       string    `json:"path"`
	Status     int       `json:"status"`
	Blocked    bool      `json:"blocked,omitempty"`
	Error      string    `json:"error,omitempty"`
}

// RequestLog collects Request records in memory.
// RU: Накапливает записи Request в памяти.
type RequestLog struct {
	mu   sync.Mutex
	rows []Request
}

func (l *RequestLog) add(r Request) {
	l.mu.Lock()
	l.rows = append(l.rows, r)
	l.mu.Unlock()
}

// Rows returns a copy of the collected records ordered by time.
// RU: Возвращает копию записей, упорядоченную по времени.
func (l *RequestLog) Rows() []Request {
	l.mu.Lock()
	defer l.mu.Unlock()
	out := append([]Request{}, l.rows...)
	sort.SliceStable(out, func(i, j int) bool { return out[i].At.Before(out[j].At) })
	return out
}

// WriteFile stores the log as JSON lines.
// RU: Сохраняет журнал в формате JSON lines.
func (l *RequestLog) WriteFile(path string) error {
	f, err := os.OpenFile(path, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o640) //nolint:gosec // path is the run directory chosen by the operator
	if err != nil {
		return fmt.Errorf("open request log: %w", err)
	}
	enc := json.NewEncoder(f)
	for _, r := range l.Rows() {
		if err := enc.Encode(r); err != nil {
			_ = f.Close()
			return fmt.Errorf("write request log: %w", err)
		}
	}
	if err := f.Close(); err != nil {
		return fmt.Errorf("close request log: %w", err)
	}
	return nil
}

// GuardTransport logs every request and refuses calls to paid hosts before they leave the process.
// RU: Журналирует каждый запрос и отклоняет вызовы платных хостов до выхода из процесса.
type GuardTransport struct {
	Base http.RoundTripper
	Log  *RequestLog
	Now  func() time.Time
}

// RoundTrip implements http.RoundTripper.
// RU: Реализует http.RoundTripper.
func (g GuardTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	now := time.Now
	if g.Now != nil {
		now = g.Now
	}
	info, _ := req.Context().Value(callKey{}).(callInfo)
	row := Request{
		Schema: SchemaRequest, At: now().UTC(), Candidate: info.candidate, QuestionID: info.question,
		Method: req.Method, Host: req.URL.Hostname(), Path: req.URL.Path,
	}
	if IsPaidHost(req.URL.Hostname()) {
		row.Blocked = true
		row.Error = "paid endpoint blocked"
		g.Log.add(row)
		return nil, fmt.Errorf("guard: %s is outside the free scope", req.URL.Hostname())
	}
	base := g.Base
	if base == nil {
		base = http.DefaultTransport
	}
	resp, err := base.RoundTrip(req)
	if err != nil {
		row.Error = err.Error()
		g.Log.add(row)
		return nil, err //nolint:wrapcheck // transport errors pass through unchanged
	}
	row.Status = resp.StatusCode
	g.Log.add(row)
	return resp, nil
}
