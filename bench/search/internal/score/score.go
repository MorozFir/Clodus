package score

import (
	"context"
	"fmt"
	"path/filepath"
	"sync"

	"github.com/MorozFir/clodus/bench/search/internal/harness"
	"github.com/MorozFir/clodus/bench/search/internal/question"
	"github.com/MorozFir/clodus/bench/search/internal/record"
)

// ScoresFile is the name of the scores file inside a run directory.
// RU: Имя файла оценок внутри каталога запуска.
const ScoresFile = "scores.jsonl"

// EN: Score statuses.
// RU: Статусы оценки.
const (
	StatusScored    = "scored"
	StatusNoResults = "no-results"
	StatusError     = "error"
)

// Score is the evaluation of one result.
// RU: Оценка одного результата.
type Score struct {
	Schema              string     `json:"schema"`
	RunID               string     `json:"run_id"`
	Candidate           string     `json:"candidate"`
	Class               string     `json:"class"`
	QuestionID          string     `json:"question_id"`
	Status              string     `json:"status"`
	Error               string     `json:"error,omitempty"`
	Answer              string     `json:"answer"`
	Accuracy            int        `json:"accuracy"`
	Freshness           int        `json:"freshness"`
	Rationale           string     `json:"rationale"`
	Citations           []Citation `json:"citations"`
	CitationCorrectness float64    `json:"citation_correctness"`
	PromptTokens        int        `json:"prompt_tokens"`
	CompletionTokens    int        `json:"completion_tokens"`
	ReferenceOnly       bool       `json:"reference_only"`
}

// ID identifies a score inside a run.
// RU: Идентифицирует оценку внутри запуска.
func (s Score) ID() string { return s.Candidate + "/" + s.QuestionID }

// Options configures scoring of a run.
// RU: Параметры оценки запуска.
type Options struct {
	RunDir    string
	Questions []question.Question
	Model     Completer
	Fetcher   Fetcher
	Workers   int
}

// Run scores every successful result of the run and writes scores.jsonl.
// RU: Оценивает каждый успешный результат запуска и пишет scores.jsonl.
func Run(ctx context.Context, opts Options) ([]Score, error) {
	results, err := record.ReadAll[record.Result](filepath.Join(opts.RunDir, harness.ResultsFile))
	if err != nil {
		return nil, fmt.Errorf("read results: %w", err)
	}
	qs := question.Index(opts.Questions)
	workers := max(opts.Workers, 1)
	out := make([]Score, len(results))
	valid := make([]bool, len(results))
	sem := make(chan struct{}, workers)
	var wg sync.WaitGroup
	for i, res := range results {
		q, ok := qs[res.QuestionID]
		if !ok || res.Status != record.StatusOK {
			continue
		}
		valid[i] = true
		wg.Add(1)
		sem <- struct{}{}
		go func() {
			defer wg.Done()
			defer func() { <-sem }()
			out[i] = scoreOne(ctx, opts, q, res)
		}()
	}
	wg.Wait()
	var scores []Score
	for i := range out {
		if valid[i] {
			scores = append(scores, out[i])
		}
	}
	w, err := record.NewWriter(filepath.Join(opts.RunDir, ScoresFile))
	if err != nil {
		return nil, fmt.Errorf("open scores: %w", err)
	}
	defer func() { _ = w.Close() }()
	for _, s := range scores {
		if err := w.Write(s); err != nil {
			return nil, fmt.Errorf("write score: %w", err)
		}
	}
	return scores, nil
}

func scoreOne(ctx context.Context, opts Options, q question.Question, res record.Result) Score {
	s := Score{
		Schema: record.SchemaScore, RunID: res.RunID, Candidate: res.Candidate, Class: res.Class,
		QuestionID: res.QuestionID, ReferenceOnly: res.ReferenceOnly, Citations: []Citation{},
	}
	if len(res.Items) == 0 && res.Answer == "" {
		s.Status = StatusNoResults
		s.Rationale = "the tool returned no items and no answer"
		return s
	}
	s.Citations = CheckCitations(ctx, opts.Fetcher, q, res)
	s.CitationCorrectness = Correctness(s.Citations)
	answer, c1, err := Synthesize(ctx, opts.Model, q, res)
	s.PromptTokens, s.CompletionTokens = c1.PromptTokens, c1.CompletionTokens
	if err != nil {
		s.Status, s.Error = StatusError, err.Error()
		return s
	}
	s.Answer = answer
	j, c2, err := Judge(ctx, opts.Model, q, answer)
	s.PromptTokens += c2.PromptTokens
	s.CompletionTokens += c2.CompletionTokens
	if err != nil {
		s.Status, s.Error = StatusError, err.Error()
		return s
	}
	s.Status, s.Accuracy, s.Freshness, s.Rationale = StatusScored, j.Accuracy, j.Freshness, j.Rationale
	return s
}
