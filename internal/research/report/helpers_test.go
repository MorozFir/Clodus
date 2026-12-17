package report_test

import (
	"context"
	"encoding/json"
	"errors"
	"io/fs"
	"sync"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/report"
)

const (
	urlGoBlog   = "https://go.dev/blog/context"
	urlSpec     = "https://go.dev/ref/spec"
	quoteGoBlog = "Canceling a Context cancels all Contexts derived from it"
	pageGoBlog  = "Package context defines the Context type. Canceling a Context cancels all Contexts derived from it.\nThe rest is omitted."
)

// EN: sampleReport returns a valid report with an external and an internal citation.
// RU: sampleReport возвращает допустимый отчет с внешней и внутренней цитатой.
func sampleReport() report.Report {
	return report.Report{
		Question:    "How does context cancellation propagate in Go?",
		ShortAnswer: "Cancelling a parent context cancels every context derived from it.",
		Created:     "2026-10-11T09:30:00Z",
		Findings: []report.Finding{
			{
				Claim:      "Cancelling a parent cancels its children.",
				Confidence: report.ConfidenceHigh,
				Citations: []report.Citation{
					{URL: urlGoBlog, RetrievedAt: "2026-10-11T09:20:00Z", Quote: quoteGoBlog},
					{Location: "internal/ctx/ctx.go:12", Quote: "func WithCancel"},
				},
			},
			{
				Claim:      "A derived context outlives neither its parent nor its deadline.",
				Confidence: report.ConfidenceMedium,
				Citations: []report.Citation{
					{URL: urlSpec, RetrievedAt: "2026-10-11T09:21:00Z", Quote: "deadline"},
				},
			},
		},
		Gaps:           []string{"Behaviour of custom Context implementations is not documented."},
		Contradictions: []string{"One article states that cancellation is synchronous."},
		Providers:      []string{"searxng", "duckduckgo"},
		EstimatedCost:  report.Cost{Amount: 0.004, Currency: "USD"},
	}
}

// EN: reportJSON encodes a report the way a caller sends it.
// RU: reportJSON кодирует отчет так, как его отправляет вызывающая сторона.
func reportJSON(t *testing.T, r report.Report) []byte {
	t.Helper()
	data, err := json.Marshal(r)
	require.NoError(t, err)
	return data
}

// EN: mutatedJSON encodes the sample report, lets mutate edit its generic JSON form and encodes it again.
// RU: mutatedJSON кодирует образец отчета, дает mutate изменить его общую JSON-форму и кодирует заново.
func mutatedJSON(t *testing.T, mutate func(doc map[string]any)) []byte {
	t.Helper()
	var doc map[string]any
	require.NoError(t, json.Unmarshal(reportJSON(t, sampleReport()), &doc))
	mutate(doc)
	data, err := json.Marshal(doc)
	require.NoError(t, err)
	return data
}

// EN: citationDoc returns the generic form of citation ci of finding fi.
// RU: citationDoc возвращает общую форму цитаты ci находки fi.
func citationDoc(t *testing.T, doc map[string]any, fi, ci int) map[string]any {
	t.Helper()
	findings, ok := doc["findings"].([]any)
	require.True(t, ok)
	finding, ok := findings[fi].(map[string]any)
	require.True(t, ok)
	citations, ok := finding["citations"].([]any)
	require.True(t, ok)
	citation, ok := citations[ci].(map[string]any)
	require.True(t, ok)
	return citation
}

// EN: findingDoc returns the generic form of finding fi.
// RU: findingDoc возвращает общую форму находки fi.
func findingDoc(t *testing.T, doc map[string]any, fi int) map[string]any {
	t.Helper()
	findings, ok := doc["findings"].([]any)
	require.True(t, ok)
	finding, ok := findings[fi].(map[string]any)
	require.True(t, ok)
	return finding
}

// EN: requireFailure asserts a real failure: an error that is not the not-implemented sentinel.
// RU: requireFailure проверяет настоящий отказ: ошибку, не равную заглушке not-implemented.
func requireFailure(t *testing.T, err error) {
	t.Helper()
	require.Error(t, err)
	require.NotErrorIs(t, err, report.ErrNotImplemented, "the behavior is not implemented yet")
}

// EN: requireValidationError asserts a *report.ValidationError and returns it.
// RU: requireValidationError проверяет *report.ValidationError и возвращает его.
func requireValidationError(t *testing.T, err error) *report.ValidationError {
	t.Helper()
	requireFailure(t, err)
	var verr *report.ValidationError
	require.ErrorAs(t, err, &verr)
	require.NotEmpty(t, verr.Violations)
	return verr
}

// EN: assertSameJSON compares two reports by their JSON form.
// RU: assertSameJSON сравнивает два отчета по их JSON-форме.
func assertSameJSON(t *testing.T, want, got report.Report) {
	t.Helper()
	assert.JSONEq(t, string(reportJSON(t, want)), string(reportJSON(t, got)))
}

// EN: mapSource is a Source over a fixed set of pages that counts lookups.
// RU: mapSource - Source над фиксированным набором страниц, считающий обращения.
type mapSource struct {
	mu    sync.Mutex
	pages map[string]report.Page
	calls []string
}

func newMapSource(pages map[string]report.Page) *mapSource { return &mapSource{pages: pages} }

// EN: Lookup implements report.Source.
// RU: Lookup реализует report.Source.
func (s *mapSource) Lookup(_ context.Context, url string) (report.Page, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.calls = append(s.calls, url)
	page, ok := s.pages[url]
	return page, ok, nil
}

func (s *mapSource) lookups() []string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return append([]string(nil), s.calls...)
}

var errSourceDown = errors.New("fetch log is unavailable")

// EN: failingSource always fails the lookup.
// RU: failingSource всегда завершает поиск ошибкой.
type failingSource struct{}

// EN: Lookup implements report.Source.
// RU: Lookup реализует report.Source.
func (failingSource) Lookup(context.Context, string) (report.Page, bool, error) {
	return report.Page{}, false, errSourceDown
}

// EN: recordingFS wraps a file system and records every name that is opened.
// RU: recordingFS оборачивает файловую систему и записывает каждое открываемое имя.
type recordingFS struct {
	inner fs.FS
	mu    sync.Mutex
	names []string
}

// EN: Open implements fs.FS.
// RU: Open реализует fs.FS.
func (r *recordingFS) Open(name string) (fs.File, error) {
	r.mu.Lock()
	r.names = append(r.names, name)
	r.mu.Unlock()
	return r.inner.Open(name)
}

func (r *recordingFS) opened() []string {
	r.mu.Lock()
	defer r.mu.Unlock()
	return append([]string(nil), r.names...)
}
