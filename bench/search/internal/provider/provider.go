// Package provider holds the minimal clients of every benchmark candidate.
// RU: Пакет содержит минимальные клиенты всех кандидатов бенчмарка.
package provider

import (
	"context"
	"net/http"
	"os"
	"regexp"
	"strings"
	"time"

	"github.com/MorozFir/clodus/bench/search/internal/question"
	"github.com/MorozFir/clodus/bench/search/internal/record"
)

// Response is what a candidate returns for one question.
// RU: Ответ кандидата на один вопрос.
type Response struct {
	Items     []record.Item
	Answer    string
	Raw       []byte
	Truncated bool
	Attempts  int
	// CostUSD overrides the static estimate when the provider reports the real cost.
	// RU: Переопределяет статическую оценку, если провайдер вернул фактическую стоимость.
	CostUSD *float64
	// LatencyMS overrides the measured latency for captured sessions.
	// RU: Переопределяет измеренную задержку для захваченных сессий.
	LatencyMS *int64
}

// Candidate is a search tool under evaluation.
// RU: Оцениваемый поисковый инструмент.
type Candidate interface {
	// ID is the stable candidate identifier.
	// RU: Стабильный идентификатор кандидата.
	ID() string
	// Classes lists the source classes the candidate applies to.
	// RU: Классы источников, к которым применим кандидат.
	Classes() []string
	// RequiredEnv lists environment variables that must all be set to run the candidate.
	// RU: Переменные окружения, которые должны быть заданы для запуска кандидата.
	RequiredEnv() []string
	// CostPerQuery is the static estimate in USD, used when the response carries no cost.
	// RU: Статическая оценка стоимости запроса в USD, если ответ не содержит стоимости.
	CostPerQuery() float64
	// ReferenceOnly marks candidates that are captured for reference and never selected.
	// RU: Отмечает кандидатов, результаты которых только справочные.
	ReferenceOnly() bool
	// Search runs one question.
	// RU: Выполняет один вопрос.
	Search(ctx context.Context, q question.Question) (Response, error)
}

// Applicable is implemented by candidates that apply only to some questions.
// RU: Реализуется кандидатами, применимыми лишь к части вопросов.
type Applicable interface {
	// Applies reports whether the question can be run; the string explains a refusal.
	// RU: Сообщает, можно ли выполнить вопрос; строка объясняет отказ.
	Applies(q question.Question) (bool, string)
}

// Throttled is implemented by candidates with a minimum interval between calls.
// RU: Реализуется кандидатами с минимальным интервалом между вызовами.
type Throttled interface {
	// MinInterval is the minimum pause between two questions.
	// RU: Минимальная пауза между двумя вопросами.
	MinInterval() time.Duration
}

// Config carries what clients need from the process environment.
// RU: Содержит то, что клиентам нужно от окружения процесса.
type Config struct {
	Getenv      func(string) string
	HTTP        *http.Client
	CaptureDir  string
	MaxBodySize int64
	Backoff     time.Duration
}

func (c Config) getenv(k string) string {
	if c.Getenv != nil {
		return c.Getenv(k)
	}
	return os.Getenv(k)
}

func (c Config) httpClient() *http.Client {
	if c.HTTP != nil {
		return c.HTTP
	}
	return &http.Client{Timeout: 60 * time.Second}
}

func (c Config) caller() *Caller {
	return &Caller{HTTP: c.httpClient(), MaxBytes: c.MaxBodySize, Backoff: c.Backoff}
}

// All returns every candidate of the benchmark.
// RU: Возвращает всех кандидатов бенчмарка.
func All(cfg Config) []Candidate {
	return []Candidate{
		newSearXNG(cfg), newTavily(cfg), newExa(cfg), newBrave(cfg), newPerplexity(cfg), newSerper(cfg),
		newJina(cfg), newFirecrawl(cfg), newContext7(cfg), newDeepWiki(cfg), newGitHub(cfg),
		newArXiv(cfg), newOpenAlex(cfg), newCrossref(cfg), newSemanticScholar(cfg),
		newCrawl4AI(cfg), newLocalExtract(cfg),
		newCapture(cfg, "builtin-websearch"), newCapture(cfg, "builtin-webfetch"),
	}
}

// MissingEnv returns the required variables of c that are unset or empty.
// RU: Возвращает обязательные переменные кандидата c, которые не заданы или пусты.
func MissingEnv(c Candidate, getenv func(string) string) []string {
	var missing []string
	for _, k := range c.RequiredEnv() {
		if strings.TrimSpace(getenv(k)) == "" {
			missing = append(missing, k)
		}
	}
	return missing
}

// HasClass reports whether c applies to class.
// RU: Сообщает, применим ли кандидат c к классу class.
func HasClass(c Candidate, class string) bool {
	for _, k := range c.Classes() {
		if k == class {
			return true
		}
	}
	return false
}

var (
	wordRe = regexp.MustCompile(`[\p{L}\p{N}][\p{L}\p{N}.+#/_-]*`)
	stop   = map[string]bool{
		"a": true, "an": true, "the": true, "of": true, "in": true, "on": true, "to": true, "is": true, "are": true,
		"and": true, "or": true, "what": true, "which": true, "how": true, "does": true, "do": true, "did": true,
		"for": true, "by": true, "with": true, "its": true, "it": true, "that": true, "this": true, "from": true,
		"who": true, "when": true, "where": true, "be": true, "as": true, "at": true, "was": true, "were": true,
		"has": true, "have": true, "between": true, "both": true, "each": true, "their": true, "latest": true,
	}
)

// Keywords extracts at most max significant words of a question.
// RU: Выделяет не более max значимых слов вопроса.
func Keywords(q string, max int) []string {
	var out []string
	for _, w := range wordRe.FindAllString(q, -1) {
		if stop[strings.ToLower(w)] {
			continue
		}
		out = append(out, w)
		if len(out) == max {
			break
		}
	}
	return out
}

func clip(s string, n int) string {
	s = strings.Join(strings.Fields(s), " ")
	r := []rune(s)
	if len(r) <= n {
		return s
	}
	return string(r[:n])
}

// OptionalSecretEnv lists variables that are optional for a candidate but still carry secrets.
// RU: Переменные, необязательные для кандидата, но содержащие секреты.
var OptionalSecretEnv = []string{"OPENALEX_API_KEY", "SEMANTIC_SCHOLAR_API_KEY", "CONTEXT7_API_KEY"}
