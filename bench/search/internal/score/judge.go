package score

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/MorozFir/clodus/bench/search/internal/question"
	"github.com/MorozFir/clodus/bench/search/internal/record"
)

// EN: Prompts are fixed constants: the same synthesis prompt is used for every tool,
// so only the tool results vary between candidates.
// RU: Промпты — фиксированные константы: один и тот же промпт синтеза используется для
// всех инструментов, поэтому между кандидатами меняются только результаты инструмента.
const (
	SynthesisSystem = "You answer a research question using only the numbered search results provided. " +
		"Cite the results you rely on as [n]. If the results do not contain the answer, say that they do not. " +
		"Answer in at most 120 words."

	JudgeSystem = `You grade an answer against a reference answer. Reply with one JSON object and nothing else:
{"accuracy": 0-3, "freshness": 0-3, "rationale": "one or two sentences"}
accuracy: 3 = matches the reference answer completely and correctly; 2 = correct but misses a secondary detail;
1 = partly correct or vague; 0 = wrong, contradictory, missing or states that the answer is unknown.
freshness: judged against the as_of date of the reference answer. 3 = reflects the state at as_of;
2 = slightly outdated but not misleading; 1 = outdated in a way that changes the answer; 0 = no usable time information or wrong period.
Use the reference answer as the ground truth; ignore style and length.`
)

// Judgement is the rating of one synthesized answer.
// RU: Оценка одного синтезированного ответа.
type Judgement struct {
	Accuracy  int    `json:"accuracy"`
	Freshness int    `json:"freshness"`
	Rationale string `json:"rationale"`
}

// Synthesize builds the answer from the tool result with the fixed prompt.
// RU: Строит ответ по результату инструмента с фиксированным промптом.
func Synthesize(ctx context.Context, c Completer, q question.Question, res record.Result) (string, Completion, error) {
	var sb strings.Builder
	fmt.Fprintf(&sb, "Question: %s\n\nSearch results:\n", q.Question)
	for i, it := range res.Items {
		fmt.Fprintf(&sb, "[%d] %s\nURL: %s\n%s\n\n", i+1, it.Title, it.URL, it.Snippet)
	}
	if res.Answer != "" {
		fmt.Fprintf(&sb, "Summary provided by the search tool:\n%s\n", res.Answer)
	}
	comp, err := c.Complete(ctx, SynthesisSystem, sb.String())
	if err != nil {
		return "", Completion{}, fmt.Errorf("synthesize answer: %w", err)
	}
	return strings.TrimSpace(comp.Text), comp, nil
}

// Judge rates answer against the reference answer of q.
// RU: Оценивает ответ answer относительно эталонного ответа вопроса q.
func Judge(ctx context.Context, c Completer, q question.Question, answer string) (Judgement, Completion, error) {
	user := fmt.Sprintf("as_of: %s\nQuestion: %s\nReference answer: %s\n\nAnswer to grade:\n%s",
		q.AsOf, q.Question, q.ReferenceAnswer, answer)
	comp, err := c.Complete(ctx, JudgeSystem, user)
	if err != nil {
		return Judgement{}, Completion{}, fmt.Errorf("judge answer: %w", err)
	}
	j, err := ParseJudgement(comp.Text)
	if err != nil {
		return Judgement{}, comp, err
	}
	return j, comp, nil
}

// ParseJudgement extracts and validates the JSON object of a judge reply.
// RU: Извлекает и проверяет JSON-объект из ответа судьи.
func ParseJudgement(text string) (Judgement, error) {
	start, end := strings.Index(text, "{"), strings.LastIndex(text, "}")
	if start < 0 || end < start {
		return Judgement{}, fmt.Errorf("judge reply has no JSON object: %q", clipText(text, 80))
	}
	var j Judgement
	if err := json.Unmarshal([]byte(text[start:end+1]), &j); err != nil {
		return Judgement{}, fmt.Errorf("decode judge reply: %w", err)
	}
	for name, v := range map[string]int{"accuracy": j.Accuracy, "freshness": j.Freshness} {
		if v < 0 || v > 3 {
			return Judgement{}, fmt.Errorf("judge %s %d is outside 0-3", name, v)
		}
	}
	return j, nil
}

func clipText(s string, n int) string {
	r := []rune(strings.Join(strings.Fields(s), " "))
	if len(r) <= n {
		return string(r)
	}
	return string(r[:n])
}
