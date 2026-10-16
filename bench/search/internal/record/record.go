// Package record defines the JSON-lines formats written by the harness and the scorer.
// RU: Пакет описывает форматы JSON-lines, которые пишут харнесс и оценщик.
package record

import (
	"bufio"
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"sync"
	"time"
)

// EN: Schema identifiers; a change of a record layout bumps the suffix.
// RU: Идентификаторы схем; изменение формата записи увеличивает суффикс.
const (
	SchemaResult    = "bench-result/v1"
	SchemaExclusion = "bench-exclusion/v1"
	SchemaScore     = "bench-score/v1"
	SchemaManifest  = "bench-manifest/v1"
)

// EN: Result statuses.
// RU: Статусы результата.
const (
	StatusOK    = "ok"
	StatusError = "error"
)

// Item is one returned search item.
// RU: Один возвращённый элемент выдачи.
type Item struct {
	URL     string `json:"url"`
	Title   string `json:"title"`
	Snippet string `json:"snippet"`
}

// Result is the raw outcome of one candidate on one question.
// RU: Сырой результат одного кандидата на одном вопросе.
type Result struct {
	Schema         string    `json:"schema"`
	RunID          string    `json:"run_id"`
	Candidate      string    `json:"candidate"`
	Class          string    `json:"class"`
	QuestionID     string    `json:"question_id"`
	Query          string    `json:"query"`
	Status         string    `json:"status"`
	Error          string    `json:"error,omitempty"`
	Items          []Item    `json:"items"`
	Answer         string    `json:"answer,omitempty"`
	ResponseSHA256 string    `json:"response_sha256"`
	Truncated      bool      `json:"truncated"`
	LatencyMS      int64     `json:"latency_ms"`
	CostUSD        float64   `json:"cost_usd"`
	Attempts       int       `json:"attempts"`
	ReferenceOnly  bool      `json:"reference_only"`
	StartedAt      time.Time `json:"started_at"`
}

// Exclusion records why a candidate was not run for a class or a question.
// RU: Фиксирует, почему кандидат не запускался для класса или вопроса.
type Exclusion struct {
	Schema        string `json:"schema"`
	RunID         string `json:"run_id"`
	Candidate     string `json:"candidate"`
	Class         string `json:"class"`
	QuestionID    string `json:"question_id,omitempty"`
	Reason        string `json:"reason"`
	ReferenceOnly bool   `json:"reference_only"`
}

// Manifest describes one run.
// RU: Описание одного запуска.
type Manifest struct {
	Schema         string    `json:"schema"`
	RunID          string    `json:"run_id"`
	StartedAt      time.Time `json:"started_at"`
	FinishedAt     time.Time `json:"finished_at"`
	Classes        []string  `json:"classes"`
	Candidates     []string  `json:"candidates"`
	Questions      int       `json:"questions"`
	Replay         bool      `json:"replay"`
	Results        int       `json:"results"`
	Errors         int       `json:"errors"`
	Exclusions     int       `json:"exclusions"`
	EstimatedCost  float64   `json:"estimated_cost_usd"`
	BudgetUSD      float64   `json:"budget_usd,omitempty"`
	QuestionSetSHA string    `json:"question_set_sha256"`
}

// Writer appends JSON lines to a file; it is safe for concurrent use.
// RU: Дописывает JSON-строки в файл; безопасен для конкурентного использования.
type Writer struct {
	mu sync.Mutex
	f  *os.File
}

// NewWriter creates (or truncates) path.
// RU: Создаёт (или очищает) файл path.
func NewWriter(path string) (*Writer, error) {
	f, err := os.Create(path) //nolint:gosec // path is built from the operator-provided output directory
	if err != nil {
		return nil, fmt.Errorf("create %s: %w", path, err)
	}
	return &Writer{f: f}, nil
}

// Write appends v as one JSON line.
// RU: Дописывает v одной JSON-строкой.
func (w *Writer) Write(v any) error {
	b, err := json.Marshal(v)
	if err != nil {
		return fmt.Errorf("marshal record: %w", err)
	}
	b = append(b, '\n')
	w.mu.Lock()
	defer w.mu.Unlock()
	if _, err := w.f.Write(b); err != nil {
		return fmt.Errorf("write record: %w", err)
	}
	return nil
}

// Close closes the file.
// RU: Закрывает файл.
func (w *Writer) Close() error {
	if err := w.f.Close(); err != nil {
		return fmt.Errorf("close record file: %w", err)
	}
	return nil
}

// ReadAll reads every JSON line of path into a slice of T.
// RU: Читает все JSON-строки файла path в срез T.
func ReadAll[T any](path string) ([]T, error) {
	f, err := os.Open(path) //nolint:gosec // path is built from the operator-provided run directory
	if err != nil {
		return nil, fmt.Errorf("open %s: %w", path, err)
	}
	defer func() { _ = f.Close() }()
	return decodeLines[T](f, path)
}

func decodeLines[T any](r io.Reader, name string) ([]T, error) {
	var out []T
	sc := bufio.NewScanner(r)
	sc.Buffer(make([]byte, 0, 64*1024), 16*1024*1024)
	line := 0
	for sc.Scan() {
		line++
		b := bytes.TrimSpace(sc.Bytes())
		if len(b) == 0 {
			continue
		}
		var v T
		if err := json.Unmarshal(b, &v); err != nil {
			return nil, fmt.Errorf("%s:%d: %w", name, line, err)
		}
		out = append(out, v)
	}
	if err := sc.Err(); err != nil {
		return nil, fmt.Errorf("scan %s: %w", name, err)
	}
	return out, nil
}

// WriteJSON writes v as indented JSON to path.
// RU: Записывает v в path как JSON с отступами.
func WriteJSON(path string, v any) error {
	b, err := json.MarshalIndent(v, "", "  ")
	if err != nil {
		return fmt.Errorf("marshal %s: %w", path, err)
	}
	if err := os.WriteFile(path, append(b, '\n'), 0o600); err != nil {
		return fmt.Errorf("write %s: %w", path, err)
	}
	return nil
}
