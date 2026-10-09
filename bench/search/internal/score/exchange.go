package score

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"

	"github.com/MorozFir/clodus/bench/search/internal/harness"
	"github.com/MorozFir/clodus/bench/search/internal/question"
	"github.com/MorozFir/clodus/bench/search/internal/record"
)

// EN: Names inside a run directory.
// RU: Имена внутри каталога запуска.
const (
	JudgingDir    = "judging"
	VerdictsDir   = "verdicts"
	ScoresFile    = "scores.jsonl"
	CitationsFile = "citations.jsonl"
	ExportFile    = "manifest.json"
)

// EN: Score statuses.
// RU: Статусы оценки.
const (
	StatusScored    = "scored"
	StatusNoResults = "no-results"
)

// ExportManifest describes an exported judging set.
// RU: Описание экспортированного набора для оценки.
type ExportManifest struct {
	RunID         string   `json:"run_id"`
	PromptsSHA256 string   `json:"prompts_sha256"`
	Items         int      `json:"items"`
	Batches       []string `json:"batches"`
	NoResults     int      `json:"no_results"`
}

// Export writes judging batches and the prompt files into <runDir>/judging.
// Results without items and answer need no judging and are not exported.
// RU: Пишет пакеты для оценки и файлы промптов в <runDir>/judging.
// Результаты без элементов и ответа не требуют оценки и не экспортируются.
func Export(runDir string, qs []question.Question, batchSize int) (ExportManifest, error) {
	if batchSize <= 0 {
		return ExportManifest{}, errors.New("batch size must be positive")
	}
	results, err := record.ReadAll[record.Result](filepath.Join(runDir, harness.ResultsFile))
	if err != nil {
		return ExportManifest{}, fmt.Errorf("read results: %w", err)
	}
	idx := question.Index(qs)
	var items []JudgeItem
	man := ExportManifest{PromptsSHA256: PromptsSHA256()}
	for _, r := range results {
		q, ok := idx[r.QuestionID]
		if !ok {
			return ExportManifest{}, fmt.Errorf("result %s refers to unknown question %q", r.Candidate, r.QuestionID)
		}
		man.RunID = r.RunID
		if r.Status != record.StatusOK {
			continue
		}
		if len(r.Items) == 0 && r.Answer == "" {
			man.NoResults++
			continue
		}
		items = append(items, JudgeItem{
			Schema: SchemaJudgeItem, ItemID: ItemID(r.Candidate, r.QuestionID), RunID: r.RunID, Candidate: r.Candidate,
			Class: r.Class, QuestionID: r.QuestionID, Question: q.Question, AsOf: q.AsOf, ReferenceAnswer: q.ReferenceAnswer,
			ReferenceSources: q.ReferenceSources, ToolItems: r.Items, ToolAnswer: r.Answer,
		})
	}
	sort.Slice(items, func(i, j int) bool { return items[i].ItemID < items[j].ItemID })
	man.Items = len(items)

	dir := filepath.Join(runDir, JudgingDir)
	if err := os.MkdirAll(filepath.Join(dir, "batches"), 0o750); err != nil {
		return ExportManifest{}, fmt.Errorf("create judging directory: %w", err)
	}
	if err := os.MkdirAll(filepath.Join(dir, VerdictsDir), 0o750); err != nil {
		return ExportManifest{}, fmt.Errorf("create verdicts directory: %w", err)
	}
	if err := writePrompts(dir); err != nil {
		return ExportManifest{}, err
	}
	for i := 0; i*batchSize < len(items); i++ {
		name := fmt.Sprintf("batch-%03d.jsonl", i+1)
		w, err := record.NewWriter(filepath.Join(dir, "batches", name))
		if err != nil {
			return ExportManifest{}, fmt.Errorf("open batch: %w", err)
		}
		for _, it := range items[i*batchSize : min((i+1)*batchSize, len(items))] {
			if err := w.Write(it); err != nil {
				_ = w.Close()
				return ExportManifest{}, fmt.Errorf("write batch: %w", err)
			}
		}
		if err := w.Close(); err != nil {
			return ExportManifest{}, fmt.Errorf("close batch: %w", err)
		}
		man.Batches = append(man.Batches, name)
	}
	if err := record.WriteJSON(filepath.Join(dir, ExportFile), man); err != nil {
		return ExportManifest{}, fmt.Errorf("write export manifest: %w", err)
	}
	return man, nil
}

func writePrompts(dir string) error {
	files := map[string]string{
		"synthesis-prompt.md": "# Synthesis prompt\n\nUse this prompt unchanged for every item. Input per item: the question, the numbered " +
			"`tool_items` (title, URL, snippet) and `tool_answer` when present.\n\n```\n" + SynthesisPrompt + "\n```\n",
		"judge-rubric.md": "# Judge rubric\n\nGrade the synthesized answer of every item against `reference_answer`.\n\n```\n" + JudgePrompt + "\n```\n",
		"verdict-format.md": "# Verdict format\n\nOne JSON object per line, one file per batch in `" + VerdictsDir + "/`:\n\n```\n" +
			`{"schema":"` + SchemaVerdict + `","item_id":"<item_id>","answer":"<synthesized answer>","accuracy":0,"freshness":0,` +
			`"rationale":"...","synthesis_model":"<model id>","judge_model":"<model id>","prompts_sha256":"` + PromptsSHA256() + "\"}\n```\n\n" +
			"Every item of the batches needs exactly one verdict. One synthesis model and one judge model are used for the whole run.\n",
	}
	for name, content := range files {
		if err := os.WriteFile(filepath.Join(dir, name), []byte(content), 0o600); err != nil {
			return fmt.Errorf("write %s: %w", name, err)
		}
	}
	return nil
}

// ImportOptions configures the ingestion of verdicts.
// RU: Параметры загрузки вердиктов.
type ImportOptions struct {
	RunDir string
	// VerdictsDir defaults to <RunDir>/judging/verdicts.
	// RU: По умолчанию <RunDir>/judging/verdicts.
	VerdictsDir string
	// Partial allows items without a verdict; they are left out of the scores.
	// RU: Допускает элементы без вердикта; они не попадают в оценки.
	Partial bool
	// RequireCitations demands citations.jsonl; without it citation correctness stays zero.
	// RU: Требует citations.jsonl; без него корректность цитат остаётся нулевой.
	RequireCitations bool
}

// Import validates verdict files and writes scores.jsonl. Re-importing the same files gives identical output.
// RU: Проверяет файлы вердиктов и пишет scores.jsonl. Повторный импорт тех же файлов даёт тот же результат.
func Import(opts ImportOptions) ([]Score, error) {
	results, err := record.ReadAll[record.Result](filepath.Join(opts.RunDir, harness.ResultsFile))
	if err != nil {
		return nil, fmt.Errorf("read results: %w", err)
	}
	expected := map[string]record.Result{}
	var scores []Score
	for _, r := range results {
		if r.Status != record.StatusOK {
			continue
		}
		id := ItemID(r.Candidate, r.QuestionID)
		if len(r.Items) == 0 && r.Answer == "" {
			scores = append(scores, baseScore(r, nil))
			scores[len(scores)-1].Status = StatusNoResults
			scores[len(scores)-1].Rationale = "the tool returned no items and no answer"
			continue
		}
		expected[id] = r
	}
	citations, err := loadCitations(opts)
	if err != nil {
		return nil, err
	}
	verdicts, err := loadVerdicts(opts, expected)
	if err != nil {
		return nil, err
	}
	var missing []string
	for id, r := range expected {
		v, ok := verdicts[id]
		if !ok {
			missing = append(missing, id)
			continue
		}
		s := baseScore(r, citations[id])
		s.Status, s.Answer, s.Accuracy, s.Freshness, s.Rationale = StatusScored, v.Answer, v.Accuracy, v.Freshness, v.Rationale
		s.SynthesisModel, s.JudgeModel = v.SynthesisModel, v.JudgeModel
		scores = append(scores, s)
	}
	sort.Strings(missing)
	if len(missing) > 0 && !opts.Partial {
		return nil, fmt.Errorf("%d items have no verdict, first: %s", len(missing), strings.Join(missing[:min(3, len(missing))], ", "))
	}
	sort.Slice(scores, func(i, j int) bool { return scores[i].ID() < scores[j].ID() })
	w, err := record.NewWriter(filepath.Join(opts.RunDir, ScoresFile))
	if err != nil {
		return nil, fmt.Errorf("open scores: %w", err)
	}
	for _, s := range scores {
		if err := w.Write(s); err != nil {
			_ = w.Close()
			return nil, fmt.Errorf("write score: %w", err)
		}
	}
	if err := w.Close(); err != nil {
		return nil, fmt.Errorf("close scores: %w", err)
	}
	return scores, nil
}

func baseScore(r record.Result, cs []Citation) Score {
	if cs == nil {
		cs = []Citation{}
	}
	return Score{
		Schema: record.SchemaScore, RunID: r.RunID, Candidate: r.Candidate, Class: r.Class, QuestionID: r.QuestionID,
		Citations: cs, CitationCorrectness: Correctness(cs), ReferenceOnly: r.ReferenceOnly,
	}
}

func loadCitations(opts ImportOptions) (map[string][]Citation, error) {
	path := filepath.Join(opts.RunDir, CitationsFile)
	if _, err := os.Stat(path); err != nil {
		if opts.RequireCitations {
			return nil, fmt.Errorf("citations file %s: %w (run the citations command first)", path, err)
		}
		return map[string][]Citation{}, nil
	}
	rows, err := record.ReadAll[CitationRecord](path)
	if err != nil {
		return nil, fmt.Errorf("read citations: %w", err)
	}
	out := make(map[string][]Citation, len(rows))
	for _, r := range rows {
		out[r.ItemID] = r.Citations
	}
	return out, nil
}

func loadVerdicts(opts ImportOptions, expected map[string]record.Result) (map[string]Verdict, error) {
	dir := opts.VerdictsDir
	if dir == "" {
		dir = filepath.Join(opts.RunDir, JudgingDir, VerdictsDir)
	}
	paths, err := filepath.Glob(filepath.Join(dir, "*.jsonl"))
	if err != nil {
		return nil, fmt.Errorf("glob verdicts: %w", err)
	}
	sort.Strings(paths)
	out := map[string]Verdict{}
	for _, p := range paths {
		vs, err := record.ReadAll[Verdict](p)
		if err != nil {
			return nil, fmt.Errorf("read verdicts: %w", err)
		}
		for _, v := range vs {
			if err := v.Validate(); err != nil {
				return nil, fmt.Errorf("%s: %w", filepath.Base(p), err)
			}
			if v.PromptsSHA256 != PromptsSHA256() {
				return nil, fmt.Errorf("%s: verdict %q was produced with different prompts (hash %s)", filepath.Base(p), v.ItemID, v.PromptsSHA256)
			}
			if _, ok := expected[v.ItemID]; !ok {
				return nil, fmt.Errorf("%s: verdict for unknown item %q", filepath.Base(p), v.ItemID)
			}
			if prev, dup := out[v.ItemID]; dup && prev != v {
				return nil, fmt.Errorf("%s: conflicting verdicts for item %q", filepath.Base(p), v.ItemID)
			}
			out[v.ItemID] = v
		}
	}
	return out, uniformModels(out)
}

// uniformModels enforces one synthesis model and one judge model for the whole run.
// RU: Требует одну модель синтеза и одну модель оценки на весь запуск.
func uniformModels(vs map[string]Verdict) error {
	var synth, judge string
	for _, v := range vs {
		if synth == "" {
			synth, judge = v.SynthesisModel, v.JudgeModel
		}
		if v.SynthesisModel != synth || v.JudgeModel != judge {
			return fmt.Errorf("verdict %q uses models (%s, %s), others use (%s, %s): one model pair per run is required",
				v.ItemID, v.SynthesisModel, v.JudgeModel, synth, judge)
		}
	}
	return nil
}
