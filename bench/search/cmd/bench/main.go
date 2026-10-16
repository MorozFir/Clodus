// Command bench runs the search tool benchmark: validate, run, export, citations, import, sheet, agree, summary.
// RU: Команда bench запускает бенчмарк поисковых инструментов: validate, run, export, citations, import, sheet, agree, summary.
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"time"

	"github.com/MorozFir/clodus/bench/search/internal/harness"
	"github.com/MorozFir/clodus/bench/search/internal/provider"
	"github.com/MorozFir/clodus/bench/search/internal/question"
	"github.com/MorozFir/clodus/bench/search/internal/record"
	"github.com/MorozFir/clodus/bench/search/internal/score"
)

const defaultQuestions = "../../memory-bank/intents/researcher-agent/research/benchmark/questions"

func main() {
	os.Exit(realMain())
}

func realMain() int {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt)
	defer stop()
	if err := run(ctx, os.Args[1:], os.Stdout); err != nil {
		_, _ = fmt.Fprintln(os.Stderr, "error:", err)
		return 1
	}
	return 0
}

// say writes a formatted line to out; write errors on the console are not actionable.
// RU: Пишет форматированную строку в out; ошибки записи в консоль не требуют обработки.
func say(out io.Writer, format string, args ...any) {
	_, _ = fmt.Fprintf(out, format, args...)
}

func run(ctx context.Context, args []string, out io.Writer) error {
	if len(args) == 0 {
		return errors.New("usage: bench <validate|run|export|citations|import|sheet|agree|summary|audit> [flags]")
	}
	cmd, rest := args[0], args[1:]
	switch cmd {
	case "validate":
		return cmdValidate(rest, out)
	case "run":
		return cmdRun(ctx, rest, out)
	case "export":
		return cmdExport(rest, out)
	case "citations":
		return cmdCitations(ctx, rest, out)
	case "import":
		return cmdImport(rest, out)
	case "sheet":
		return cmdSheet(rest, out)
	case "agree":
		return cmdAgree(rest, out)
	case "summary":
		return cmdSummary(rest, out)
	case "audit":
		return cmdAudit(rest, out)
	default:
		return fmt.Errorf("unknown command %q", cmd)
	}
}

func loadQuestions(dir string) ([]question.Question, error) {
	qs, err := question.Load(dir)
	if err != nil {
		return nil, fmt.Errorf("load questions: %w", err)
	}
	if err := question.Validate(qs); err != nil {
		return nil, fmt.Errorf("validate questions: %w", err)
	}
	return qs, nil
}

func cmdValidate(args []string, out io.Writer) error {
	fs := flag.NewFlagSet("validate", flag.ContinueOnError)
	dir := fs.String("questions", defaultQuestions, "question set directory")
	if err := fs.Parse(args); err != nil {
		return fmt.Errorf("parse flags: %w", err)
	}
	qs, err := loadQuestions(*dir)
	if err != nil {
		return err
	}
	for _, c := range question.Classes {
		say(out, "%s: %d\n", c, len(question.ByClass(qs, c)))
	}
	return nil
}

func cmdRun(ctx context.Context, args []string, out io.Writer) error {
	fs := flag.NewFlagSet("run", flag.ContinueOnError)
	dir := fs.String("questions", defaultQuestions, "question set directory")
	outDir := fs.String("out", "results", "parent directory of the run directory")
	classes := fs.String("classes", strings.Join(question.Classes, ","), "comma-separated classes")
	cands := fs.String("candidates", "", "comma-separated candidate ids (default: all)")
	fixtures := fs.String("fixtures", "", "replay recorded fixtures from this directory instead of calling providers")
	captures := fs.String("captures", "", "directory with captured built-in tool sessions")
	budget := fs.Float64("budget", 0, "stop paid calls beyond this estimated spend in USD (0 = no limit)")
	if err := fs.Parse(args); err != nil {
		return fmt.Errorf("parse flags: %w", err)
	}
	qs, err := loadQuestions(*dir)
	if err != nil {
		return err
	}
	cfg := provider.Config{CaptureDir: *captures}
	reqLog := &provider.RequestLog{}
	if *fixtures != "" {
		cfg.HTTP = &http.Client{Transport: provider.ReplayTransport{Dir: *fixtures}}
	} else {
		cfg.HTTP = &http.Client{Timeout: 90 * time.Second, Transport: provider.GuardTransport{Log: reqLog}}
	}
	cs, err := selectCandidates(provider.All(cfg), *cands)
	if err != nil {
		return err
	}
	cl, err := selectClasses(*classes)
	if err != nil {
		return err
	}
	man, err := harness.Run(ctx, harness.Options{
		OutDir: *outDir, Questions: qs, Classes: cl, Candidates: cs, Replay: *fixtures != "", BudgetUSD: *budget,
		Eligible: provider.Eligible,
		Finalize: func(dir string) error {
			if *fixtures != "" {
				return nil
			}
			return reqLog.WriteFile(filepath.Join(dir, provider.RequestsFile))
		},
	})
	if err != nil {
		return fmt.Errorf("run: %w", err)
	}
	say(out, "run %s: %d results (%d errors), %d exclusions, estimated cost %.4f USD\n",
		man.RunID, man.Results, man.Errors, man.Exclusions, man.EstimatedCost)
	say(out, "directory: %s\n", filepath.Join(*outDir, man.RunID))
	return nil
}

func selectCandidates(all []provider.Candidate, list string) ([]provider.Candidate, error) {
	if list == "" {
		return all, nil
	}
	byID := map[string]provider.Candidate{}
	for _, c := range all {
		byID[c.ID()] = c
	}
	var out []provider.Candidate
	for _, id := range strings.Split(list, ",") {
		c, ok := byID[strings.TrimSpace(id)]
		if !ok {
			return nil, fmt.Errorf("unknown candidate %q", id)
		}
		out = append(out, c)
	}
	return out, nil
}

func selectClasses(list string) ([]string, error) {
	var out []string
	for _, c := range strings.Split(list, ",") {
		c = strings.TrimSpace(c)
		if !contains(question.Classes, c) {
			return nil, fmt.Errorf("unknown class %q", c)
		}
		out = append(out, c)
	}
	return out, nil
}

func contains(list []string, v string) bool {
	for _, s := range list {
		if s == v {
			return true
		}
	}
	return false
}

func cmdExport(args []string, out io.Writer) error {
	fs := flag.NewFlagSet("export", flag.ContinueOnError)
	dir := fs.String("questions", defaultQuestions, "question set directory")
	runDir := fs.String("run", "", "run directory")
	size := fs.Int("batch-size", 20, "items per judging batch")
	if err := fs.Parse(args); err != nil {
		return fmt.Errorf("parse flags: %w", err)
	}
	qs, err := loadQuestions(*dir)
	if err != nil {
		return err
	}
	man, err := score.Export(*runDir, qs, *size)
	if err != nil {
		return fmt.Errorf("export: %w", err)
	}
	say(out, "exported %d items in %d batches (%d results without items need no judging)\n", man.Items, len(man.Batches), man.NoResults)
	return nil
}

func cmdCitations(ctx context.Context, args []string, out io.Writer) error {
	fs := flag.NewFlagSet("citations", flag.ContinueOnError)
	dir := fs.String("questions", defaultQuestions, "question set directory")
	runDir := fs.String("run", "", "run directory")
	if err := fs.Parse(args); err != nil {
		return fmt.Errorf("parse flags: %w", err)
	}
	qs, err := loadQuestions(*dir)
	if err != nil {
		return err
	}
	n, err := score.CheckRun(ctx, score.HTTPFetcher{Client: &http.Client{Timeout: 30 * time.Second}}, *runDir, qs)
	if err != nil {
		return fmt.Errorf("citations: %w", err)
	}
	say(out, "checked citations of %d results\n", n)
	return nil
}

func cmdImport(args []string, out io.Writer) error {
	fs := flag.NewFlagSet("import", flag.ContinueOnError)
	runDir := fs.String("run", "", "run directory")
	verdicts := fs.String("verdicts", "", "verdict files directory (default: <run>/judging/verdicts)")
	partial := fs.Bool("partial", false, "allow items without a verdict")
	noCitations := fs.Bool("no-citations", false, "do not require citations.jsonl")
	if err := fs.Parse(args); err != nil {
		return fmt.Errorf("parse flags: %w", err)
	}
	scores, err := score.Import(score.ImportOptions{
		RunDir: *runDir, VerdictsDir: *verdicts, Partial: *partial, RequireCitations: !*noCitations,
	})
	if err != nil {
		return fmt.Errorf("import: %w", err)
	}
	say(out, "imported %d scores\n", len(scores))
	return nil
}

func cmdSheet(args []string, out io.Writer) error {
	fs := flag.NewFlagSet("sheet", flag.ContinueOnError)
	dir := fs.String("questions", defaultQuestions, "question set directory")
	runDir := fs.String("run", "", "run directory")
	fraction := fs.Float64("fraction", score.MinSampleFraction, "share of judgements per class to sample")
	seed := fs.String("seed", "", "sampling seed (default: run directory name)")
	if err := fs.Parse(args); err != nil {
		return fmt.Errorf("parse flags: %w", err)
	}
	qs, err := loadQuestions(*dir)
	if err != nil {
		return err
	}
	scores, err := record.ReadAll[score.Score](filepath.Join(*runDir, score.ScoresFile))
	if err != nil {
		return fmt.Errorf("read scores: %w", err)
	}
	if *seed == "" {
		*seed = filepath.Base(filepath.Clean(*runDir))
	}
	sample, err := score.Sample(scores, *fraction, *seed)
	if err != nil {
		return fmt.Errorf("sample: %w", err)
	}
	if err := score.WriteSheet(filepath.Join(*runDir, score.SheetFile), sample, qs); err != nil {
		return fmt.Errorf("write sheet: %w", err)
	}
	say(out, "sampled %d of %d results\n", len(sample), len(scores))
	return nil
}

func cmdAgree(args []string, out io.Writer) error {
	fs := flag.NewFlagSet("agree", flag.ContinueOnError)
	runDir := fs.String("run", "", "run directory")
	if err := fs.Parse(args); err != nil {
		return fmt.Errorf("parse flags: %w", err)
	}
	ag, err := score.ComputeAgreement(filepath.Join(*runDir, score.SheetFile))
	if err != nil {
		return fmt.Errorf("agreement: %w", err)
	}
	if err := record.WriteJSON(filepath.Join(*runDir, score.AgreementFile), ag); err != nil {
		return fmt.Errorf("write agreement: %w", err)
	}
	for _, a := range ag {
		say(out, "%s: reviewed %d/%d, exact %.2f, within one %.2f, meets threshold: %t\n",
			a.Class, a.Reviewed, a.Sampled, a.ExactRate, a.WithinOneRat, a.Meets)
	}
	return nil
}

func cmdSummary(args []string, out io.Writer) error {
	fs := flag.NewFlagSet("summary", flag.ContinueOnError)
	runDir := fs.String("run", "", "run directory")
	if err := fs.Parse(args); err != nil {
		return fmt.Errorf("parse flags: %w", err)
	}
	rows, err := score.WriteSummary(*runDir)
	if err != nil {
		return fmt.Errorf("summary: %w", err)
	}
	say(out, "summary: %d rows\n", len(rows))
	return nil
}

func cmdAudit(args []string, out io.Writer) error {
	fs := flag.NewFlagSet("audit", flag.ContinueOnError)
	runDir := fs.String("run", "", "run directory")
	if err := fs.Parse(args); err != nil {
		return fmt.Errorf("parse flags: %w", err)
	}
	rows, err := record.ReadAll[provider.Request](filepath.Join(*runDir, provider.RequestsFile))
	if err != nil {
		return fmt.Errorf("read request log: %w", err)
	}
	a := provider.AuditRequests(rows)
	if err := record.WriteJSON(filepath.Join(*runDir, "audit.json"), a); err != nil {
		return fmt.Errorf("write audit: %w", err)
	}
	say(out, "audit: %d requests, %d paid calls, %d blocked, %d violations\n", a.Requests, a.Paid, a.Blocked, len(a.Violations))
	for _, v := range a.Violations {
		say(out, "violation: %s\n", v)
	}
	if !a.OK() {
		return fmt.Errorf("audit failed: %d violations", len(a.Violations))
	}
	return nil
}
