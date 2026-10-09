package score

import (
	"encoding/csv"
	"fmt"
	"math"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"

	"github.com/MorozFir/clodus/bench/search/internal/harness"
	"github.com/MorozFir/clodus/bench/search/internal/record"
)

// EN: Summary file names.
// RU: Имена файлов сводки.
const (
	SummaryJSON = "summary.json"
	SummaryCSV  = "summary.csv"
	SummaryMD   = "summary.md"
)

// Row aggregates the results of one candidate in one class.
// RU: Агрегат результатов одного кандидата в одном классе.
type Row struct {
	Candidate       string  `json:"candidate"`
	Class           string  `json:"class"`
	ReferenceOnly   bool    `json:"reference_only"`
	Queries         int     `json:"queries"`
	Errors          int     `json:"errors"`
	Scored          int     `json:"scored"`
	MeanAccuracy    float64 `json:"mean_accuracy"`
	MeanCitation    float64 `json:"mean_citation_correctness"`
	MeanFreshness   float64 `json:"mean_freshness"`
	CostPerQueryUSD float64 `json:"cost_per_query_usd"`
	P95LatencyMS    int64   `json:"p95_latency_ms"`
}

// Summarize aggregates results and scores per candidate and class.
// RU: Агрегирует результаты и оценки по кандидатам и классам.
func Summarize(results []record.Result, scores []Score) []Row {
	type key struct{ cand, class string }
	rows := map[key]*Row{}
	lat := map[key][]int64{}
	cost := map[key]float64{}
	get := func(k key, ro bool) *Row {
		if rows[k] == nil {
			rows[k] = &Row{Candidate: k.cand, Class: k.class, ReferenceOnly: ro}
		}
		return rows[k]
	}
	for _, r := range results {
		k := key{r.Candidate, r.Class}
		row := get(k, r.ReferenceOnly)
		row.Queries++
		cost[k] += r.CostUSD
		if r.Status == record.StatusOK {
			lat[k] = append(lat[k], r.LatencyMS)
		} else {
			row.Errors++
		}
	}
	for _, s := range scores {
		if s.Status != StatusScored && s.Status != StatusNoResults {
			continue
		}
		k := key{s.Candidate, s.Class}
		row := get(k, s.ReferenceOnly)
		row.Scored++
		row.MeanAccuracy += float64(s.Accuracy)
		row.MeanFreshness += float64(s.Freshness)
		row.MeanCitation += s.CitationCorrectness
	}
	var out []Row
	for k, row := range rows {
		if row.Scored > 0 {
			n := float64(row.Scored)
			row.MeanAccuracy /= n
			row.MeanFreshness /= n
			row.MeanCitation /= n
		}
		if row.Queries > 0 {
			row.CostPerQueryUSD = cost[k] / float64(row.Queries)
		}
		row.P95LatencyMS = Percentile95(lat[k])
		out = append(out, *row)
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Class != out[j].Class {
			return out[i].Class < out[j].Class
		}
		return out[i].Candidate < out[j].Candidate
	})
	return out
}

// Percentile95 returns the nearest-rank 95th percentile; zero for an empty slice.
// RU: Возвращает 95-й перцентиль по методу ближайшего ранга; ноль для пустого среза.
func Percentile95(v []int64) int64 {
	if len(v) == 0 {
		return 0
	}
	s := append([]int64{}, v...)
	sort.Slice(s, func(i, j int) bool { return s[i] < s[j] })
	rank := int(math.Ceil(0.95 * float64(len(s))))
	return s[rank-1]
}

// WriteSummary reads a scored run directory and writes summary.json, summary.csv and summary.md.
// RU: Читает каталог оценённого запуска и пишет summary.json, summary.csv и summary.md.
func WriteSummary(runDir string) ([]Row, error) {
	results, err := record.ReadAll[record.Result](filepath.Join(runDir, harness.ResultsFile))
	if err != nil {
		return nil, fmt.Errorf("read results: %w", err)
	}
	scores, err := record.ReadAll[Score](filepath.Join(runDir, ScoresFile))
	if err != nil {
		return nil, fmt.Errorf("read scores: %w", err)
	}
	excl, err := record.ReadAll[record.Exclusion](filepath.Join(runDir, harness.ExclusionsFile))
	if err != nil {
		return nil, fmt.Errorf("read exclusions: %w", err)
	}
	rows := Summarize(results, scores)
	if err := record.WriteJSON(filepath.Join(runDir, SummaryJSON), rows); err != nil {
		return nil, fmt.Errorf("write summary json: %w", err)
	}
	if err := writeCSV(filepath.Join(runDir, SummaryCSV), rows); err != nil {
		return nil, err
	}
	if err := os.WriteFile(filepath.Join(runDir, SummaryMD), []byte(renderMarkdown(rows, excl)), 0o600); err != nil {
		return nil, fmt.Errorf("write summary md: %w", err)
	}
	return rows, nil
}

func writeCSV(path string, rows []Row) error {
	f, err := os.Create(path) //nolint:gosec // path is built from the operator-provided run directory
	if err != nil {
		return fmt.Errorf("create summary csv: %w", err)
	}
	w := csv.NewWriter(f)
	out := [][]string{{
		"class", "candidate", "reference_only", "queries", "errors", "scored",
		"mean_accuracy", "mean_citation_correctness", "mean_freshness", "cost_per_query_usd", "p95_latency_ms",
	}}
	for _, r := range rows {
		out = append(out, []string{
			r.Class, r.Candidate, strconv.FormatBool(r.ReferenceOnly), strconv.Itoa(r.Queries), strconv.Itoa(r.Errors),
			strconv.Itoa(r.Scored), f2(r.MeanAccuracy), f2(r.MeanCitation), f2(r.MeanFreshness),
			strconv.FormatFloat(r.CostPerQueryUSD, 'f', 5, 64), strconv.FormatInt(r.P95LatencyMS, 10),
		})
	}
	if err := w.WriteAll(out); err != nil {
		_ = f.Close()
		return fmt.Errorf("write summary csv: %w", err)
	}
	if err := f.Close(); err != nil {
		return fmt.Errorf("close summary csv: %w", err)
	}
	return nil
}

func f2(v float64) string { return strconv.FormatFloat(v, 'f', 2, 64) }

func renderMarkdown(rows []Row, excl []record.Exclusion) string {
	var sb strings.Builder
	sb.WriteString("# Benchmark summary\n\n")
	class := ""
	for _, r := range rows {
		if r.Class != class {
			class = r.Class
			fmt.Fprintf(&sb, "\n## %s\n\n| candidate | queries | errors | accuracy (0-3) | citation | freshness (0-3) | cost/query USD | p95 ms |\n|---|---|---|---|---|---|---|---|\n", class)
		}
		name := r.Candidate
		if r.ReferenceOnly {
			name += " (reference-only)"
		}
		fmt.Fprintf(&sb, "| %s | %d | %d | %s | %s | %s | %.5f | %d |\n", name, r.Queries, r.Errors,
			f2(r.MeanAccuracy), f2(r.MeanCitation), f2(r.MeanFreshness), r.CostPerQueryUSD, r.P95LatencyMS)
	}
	sb.WriteString("\n## Exclusions\n\n| candidate | class | question | reason |\n|---|---|---|---|\n")
	for _, e := range excl {
		fmt.Fprintf(&sb, "| %s | %s | %s | %s |\n", e.Candidate, e.Class, e.QuestionID, e.Reason)
	}
	return sb.String()
}
