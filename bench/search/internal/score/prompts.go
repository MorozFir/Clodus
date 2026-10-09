// Package score exports judging batches, imports verdicts produced outside the harness,
// checks citations, builds the human spot-check sheet and aggregates the summary.
// RU: Пакет экспортирует пакеты для оценки, импортирует вердикты, полученные вне харнесса,
// проверяет цитаты, строит лист выборочной проверки человеком и агрегирует сводку.
package score

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"strings"

	"github.com/MorozFir/clodus/bench/search/internal/question"
	"github.com/MorozFir/clodus/bench/search/internal/record"
)

// EN: Prompts are fixed constants: the same synthesis prompt and rubric are used for every tool,
// so only the tool results vary between candidates. Their hash is stored in the export
// manifest and must match in every imported verdict.
// RU: Промпты — фиксированные константы: один и тот же промпт синтеза и рубрика используются
// для всех инструментов, поэтому между кандидатами меняются только результаты инструмента.
// Их хеш хранится в манифесте экспорта и должен совпадать в каждом импортируемом вердикте.
const (
	SynthesisPrompt = `You answer a research question using only the numbered search results provided.
Cite the results you rely on as [n]. If the results do not contain the answer, say that they do not.
Answer in at most 120 words.`

	JudgePrompt = `You grade a synthesized answer against a reference answer.
Return, per item: accuracy (0-3), freshness (0-3) and a rationale of one or two sentences.

accuracy:
  3 = matches the reference answer completely and correctly
  2 = correct but misses a secondary detail
  1 = partly correct or vague
  0 = wrong, contradictory, missing, or states that the answer is unknown

freshness, judged against the as_of date of the reference answer:
  3 = reflects the state at as_of
  2 = slightly outdated but not misleading
  1 = outdated in a way that changes the answer
  0 = no usable time information or wrong period

Use the reference answer as the ground truth; ignore style and length.`
)

// PromptsSHA256 is the hash of the synthesis prompt and the judge rubric.
// RU: Хеш промпта синтеза и рубрики оценки.
func PromptsSHA256() string {
	sum := sha256.Sum256([]byte(SynthesisPrompt + "\n---\n" + JudgePrompt))
	return hex.EncodeToString(sum[:])
}

// EN: Schema identifiers of the judging exchange.
// RU: Идентификаторы схем обмена для оценки.
const (
	SchemaJudgeItem = "bench-judge-item/v1"
	SchemaVerdict   = "bench-verdict/v1"
)

// JudgeItem is one result handed over for synthesis and judging.
// RU: Один результат, передаваемый на синтез и оценку.
type JudgeItem struct {
	Schema           string            `json:"schema"`
	ItemID           string            `json:"item_id"`
	RunID            string            `json:"run_id"`
	Candidate        string            `json:"candidate"`
	Class            string            `json:"class"`
	QuestionID       string            `json:"question_id"`
	Question         string            `json:"question"`
	AsOf             string            `json:"as_of"`
	ReferenceAnswer  string            `json:"reference_answer"`
	ReferenceSources []question.Source `json:"reference_sources"`
	ToolItems        []record.Item     `json:"tool_items"`
	ToolAnswer       string            `json:"tool_answer,omitempty"`
}

// Verdict is the outcome of synthesis and judging of one item, produced outside the harness.
// RU: Итог синтеза и оценки одного элемента, полученный вне харнесса.
type Verdict struct {
	Schema         string `json:"schema"`
	ItemID         string `json:"item_id"`
	Answer         string `json:"answer"`
	Accuracy       int    `json:"accuracy"`
	Freshness      int    `json:"freshness"`
	Rationale      string `json:"rationale"`
	SynthesisModel string `json:"synthesis_model"`
	JudgeModel     string `json:"judge_model"`
	PromptsSHA256  string `json:"prompts_sha256"`
}

// ItemID builds the identifier of a result inside a run.
// RU: Строит идентификатор результата внутри запуска.
func ItemID(candidate, questionID string) string { return candidate + "/" + questionID }

// Validate checks the fields of a verdict.
// RU: Проверяет поля вердикта.
func (v Verdict) Validate() error {
	switch {
	case v.Schema != SchemaVerdict:
		return fmt.Errorf("verdict %q: schema %q, want %q", v.ItemID, v.Schema, SchemaVerdict)
	case v.ItemID == "":
		return fmt.Errorf("verdict without item_id")
	case v.Accuracy < 0 || v.Accuracy > 3:
		return fmt.Errorf("verdict %q: accuracy %d is outside 0-3", v.ItemID, v.Accuracy)
	case v.Freshness < 0 || v.Freshness > 3:
		return fmt.Errorf("verdict %q: freshness %d is outside 0-3", v.ItemID, v.Freshness)
	case strings.TrimSpace(v.Rationale) == "":
		return fmt.Errorf("verdict %q: empty rationale", v.ItemID)
	case strings.TrimSpace(v.Answer) == "":
		return fmt.Errorf("verdict %q: empty synthesized answer", v.ItemID)
	case strings.TrimSpace(v.SynthesisModel) == "" || strings.TrimSpace(v.JudgeModel) == "":
		return fmt.Errorf("verdict %q: synthesis_model and judge_model are required", v.ItemID)
	}
	return nil
}
