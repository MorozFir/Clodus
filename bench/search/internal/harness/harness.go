// Package harness runs candidates on questions and records raw results.
// RU: Пакет запускает кандидатов на вопросах и записывает сырые результаты.
package harness

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/MorozFir/clodus/bench/search/internal/provider"
	"github.com/MorozFir/clodus/bench/search/internal/question"
	"github.com/MorozFir/clodus/bench/search/internal/record"
)

// File names inside a run directory.
// RU: Имена файлов внутри каталога запуска.
const (
	ResultsFile    = "results.jsonl"
	ExclusionsFile = "exclusions.jsonl"
	ManifestFile   = "manifest.json"
)

// Options configures a run.
// RU: Параметры запуска.
type Options struct {
	// OutDir is the parent directory; the run goes to OutDir/<run-id>.
	// RU: Родительский каталог; запуск пишется в OutDir/<run-id>.
	OutDir     string
	Questions  []question.Question
	Classes    []string
	Candidates []provider.Candidate
	Getenv     func(string) string
	Now        func() time.Time
	// Replay marks a run against recorded fixtures: throttling is skipped.
	// RU: Отмечает запуск по записанным фикстурам: паузы между вызовами пропускаются.
	Replay bool
	// BudgetUSD stops paid calls once the estimated spend would exceed it; zero means no limit.
	// RU: Прекращает платные вызовы, когда оценка расходов превысит лимит; ноль — без лимита.
	BudgetUSD float64
	// Pause waits between throttled calls; nil uses a timer.
	// RU: Ожидание между вызовами с ограничением частоты; nil использует таймер.
	Pause func(ctx context.Context, d time.Duration) error
	// Finalize runs after all classes finish and before the manifest is written; it receives the run directory.
	// RU: Вызывается после завершения всех классов и до записи манифеста; получает каталог запуска.
	Finalize func(dir string) error
	// Eligible filters candidates before they run; nil admits all. A refused candidate is written to the exclusions with the returned reason.
	// RU: Фильтрует кандидатов до запуска; nil допускает всех. Отклонённый кандидат записывается в исключения с возвращённой причиной.
	Eligible func(provider.Candidate) (bool, string)
}

// NewRunID builds a unique run id from the time and random bytes.
// RU: Строит уникальный id запуска из времени и случайных байтов.
func NewRunID(now time.Time) string {
	var b [3]byte
	_, _ = rand.Read(b[:])
	return now.UTC().Format("20060102T150405Z") + "-" + hex.EncodeToString(b[:])
}

type runner struct {
	opts    Options
	runID   string
	results *record.Writer
	excl    *record.Writer
	secrets []string

	mu    sync.Mutex
	man   record.Manifest
	spent float64
}

// Run executes the benchmark and returns the manifest; the run directory is OutDir/<manifest.RunID>.
// RU: Выполняет бенчмарк и возвращает манифест; каталог запуска — OutDir/<manifest.RunID>.
func Run(ctx context.Context, opts Options) (record.Manifest, error) {
	if opts.Now == nil {
		opts.Now = time.Now
	}
	if opts.Getenv == nil {
		opts.Getenv = os.Getenv
	}
	runID := NewRunID(opts.Now())
	dir := filepath.Join(opts.OutDir, runID)
	if err := os.MkdirAll(dir, 0o750); err != nil {
		return record.Manifest{}, fmt.Errorf("create run directory: %w", err)
	}
	rw, err := record.NewWriter(filepath.Join(dir, ResultsFile))
	if err != nil {
		return record.Manifest{}, fmt.Errorf("open results: %w", err)
	}
	defer func() { _ = rw.Close() }()
	ew, err := record.NewWriter(filepath.Join(dir, ExclusionsFile))
	if err != nil {
		return record.Manifest{}, fmt.Errorf("open exclusions: %w", err)
	}
	defer func() { _ = ew.Close() }()

	qjson, err := json.Marshal(opts.Questions)
	if err != nil {
		return record.Manifest{}, fmt.Errorf("hash questions: %w", err)
	}
	sum := sha256.Sum256(qjson)
	r := &runner{opts: opts, runID: runID, results: rw, excl: ew, secrets: collectSecrets(opts)}
	r.man = record.Manifest{
		Schema: record.SchemaManifest, RunID: runID, StartedAt: opts.Now().UTC(), Classes: opts.Classes,
		Questions: len(opts.Questions), Replay: opts.Replay, BudgetUSD: opts.BudgetUSD,
		QuestionSetSHA: hex.EncodeToString(sum[:]),
	}
	for _, c := range opts.Candidates {
		r.man.Candidates = append(r.man.Candidates, c.ID())
	}

	var wg sync.WaitGroup
	errs := make(chan error, len(opts.Classes))
	for _, class := range opts.Classes {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if err := r.runClass(ctx, class); err != nil {
				errs <- err
			}
		}()
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		return record.Manifest{}, err
	}
	if opts.Finalize != nil {
		if err := opts.Finalize(dir); err != nil {
			return record.Manifest{}, fmt.Errorf("finalize run: %w", err)
		}
	}
	r.man.FinishedAt = opts.Now().UTC()
	r.man.EstimatedCost = r.spent
	if err := record.WriteJSON(filepath.Join(dir, ManifestFile), r.man); err != nil {
		return record.Manifest{}, fmt.Errorf("write manifest: %w", err)
	}
	return r.man, nil
}

func collectSecrets(opts Options) []string {
	names := append([]string{}, provider.OptionalSecretEnv...)
	for _, c := range opts.Candidates {
		names = append(names, c.RequiredEnv()...)
	}
	var out []string
	for _, n := range names {
		if v := strings.TrimSpace(opts.Getenv(n)); v != "" {
			out = append(out, v)
		}
	}
	return out
}

func (r *runner) redact(s string) string {
	for _, v := range r.secrets {
		s = strings.ReplaceAll(s, v, "[redacted]")
	}
	return s
}

func (r *runner) exclude(c provider.Candidate, class, qid, reason string) error {
	r.mu.Lock()
	r.man.Exclusions++
	r.mu.Unlock()
	if err := r.excl.Write(record.Exclusion{
		Schema: record.SchemaExclusion, RunID: r.runID, Candidate: c.ID(), Class: class, QuestionID: qid,
		Reason: reason, ReferenceOnly: c.ReferenceOnly(),
	}); err != nil {
		return fmt.Errorf("write exclusion: %w", err)
	}
	return nil
}

func (r *runner) runClass(ctx context.Context, class string) error {
	qs := question.ByClass(r.opts.Questions, class)
	for _, c := range r.opts.Candidates {
		if !provider.HasClass(c, class) {
			if err := r.exclude(c, class, "", "not applicable to class "+class); err != nil {
				return err
			}
			continue
		}
		if r.opts.Eligible != nil {
			if ok, why := r.opts.Eligible(c); !ok {
				if err := r.exclude(c, class, "", why); err != nil {
					return err
				}
				continue
			}
		}
		if missing := provider.MissingEnv(c, r.opts.Getenv); len(missing) > 0 {
			if err := r.exclude(c, class, "", "missing credentials: "+strings.Join(missing, ", ")); err != nil {
				return err
			}
			continue
		}
		if err := r.runCandidate(ctx, c, class, qs); err != nil {
			return err
		}
	}
	return nil
}

func (r *runner) runCandidate(ctx context.Context, c provider.Candidate, class string, qs []question.Question) error {
	var last time.Time
	for _, q := range qs {
		if err := ctx.Err(); err != nil {
			return fmt.Errorf("run interrupted: %w", err)
		}
		if ap, ok := c.(provider.Applicable); ok {
			if applies, why := ap.Applies(q); !applies {
				if err := r.exclude(c, class, q.ID, why); err != nil {
					return err
				}
				continue
			}
		}
		if !r.reserve(c) {
			if err := r.exclude(c, class, q.ID, "budget exhausted"); err != nil {
				return err
			}
			continue
		}
		if th, ok := c.(provider.Throttled); ok && !r.opts.Replay && !last.IsZero() {
			if wait := th.MinInterval() - time.Since(last); wait > 0 {
				if err := r.pause(ctx, wait); err != nil {
					return err
				}
			}
		}
		last = time.Now()
		if err := r.runQuestion(ctx, c, q); err != nil {
			return err
		}
	}
	return nil
}

// reserve checks the budget against the static estimate of the next call.
// RU: Проверяет бюджет по статической оценке следующего вызова.
func (r *runner) reserve(c provider.Candidate) bool {
	if r.opts.BudgetUSD <= 0 || c.CostPerQuery() == 0 {
		return true
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.spent+c.CostPerQuery() <= r.opts.BudgetUSD
}

func (r *runner) pause(ctx context.Context, d time.Duration) error {
	if r.opts.Pause != nil {
		return r.opts.Pause(ctx, d)
	}
	t := time.NewTimer(d)
	defer t.Stop()
	select {
	case <-ctx.Done():
		return fmt.Errorf("throttle wait: %w", ctx.Err())
	case <-t.C:
		return nil
	}
}

func (r *runner) runQuestion(ctx context.Context, c provider.Candidate, q question.Question) error {
	started := r.opts.Now().UTC()
	t0 := time.Now()
	resp, err := c.Search(provider.WithCall(ctx, c.ID(), q.ID), q)
	elapsed := time.Since(t0).Milliseconds()
	if resp.LatencyMS != nil {
		elapsed = *resp.LatencyMS
	}
	cost := c.CostPerQuery()
	if resp.CostUSD != nil {
		cost = *resp.CostUSD
	}
	sum := sha256.Sum256(resp.Raw)
	res := record.Result{
		Schema: record.SchemaResult, RunID: r.runID, Candidate: c.ID(), Class: q.Class, QuestionID: q.ID,
		Query: q.Question, Status: record.StatusOK, Items: resp.Items, Answer: resp.Answer,
		ResponseSHA256: hex.EncodeToString(sum[:]), Truncated: resp.Truncated, LatencyMS: elapsed,
		CostUSD: cost, Attempts: max(resp.Attempts, 1), ReferenceOnly: c.ReferenceOnly(), StartedAt: started,
	}
	if res.Items == nil {
		res.Items = []record.Item{}
	}
	if err != nil {
		res.Status = record.StatusError
		res.Error = r.redact(err.Error())
		res.CostUSD = 0
		cost = 0
	}
	r.mu.Lock()
	r.man.Results++
	if err != nil {
		r.man.Errors++
	}
	r.spent += cost
	r.mu.Unlock()
	if werr := r.results.Write(res); werr != nil {
		return fmt.Errorf("write result: %w", werr)
	}
	return nil
}

// SortedCandidates returns candidates ordered by id.
// RU: Возвращает кандидатов, упорядоченных по id.
func SortedCandidates(cs []provider.Candidate) []provider.Candidate {
	out := append([]provider.Candidate{}, cs...)
	sort.Slice(out, func(i, j int) bool { return out[i].ID() < out[j].ID() })
	return out
}
