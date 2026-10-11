// EN: Package report defines the research report contract: schema validation, Markdown rendering,
// EN: citation verification and persistence.
// RU: Пакет report задает контракт отчета об исследовании: проверку по схеме, рендеринг в Markdown,
// RU: проверку цитат и сохранение.
package report

import "errors"

// EN: ErrNotImplemented marks behavior that is not supported; no function of the package returns it.
// RU: ErrNotImplemented помечает неподдерживаемое поведение; ни одна функция пакета его не возвращает.
var ErrNotImplemented = errors.New("not implemented")

// EN: Confidence is the confidence level of a finding.
// RU: Confidence - уровень уверенности в находке.
type Confidence string

// EN: Confidence levels.
// RU: Уровни уверенности.
const (
	ConfidenceLow    Confidence = "low"
	ConfidenceMedium Confidence = "medium"
	ConfidenceHigh   Confidence = "high"
)

// EN: Cost is the estimated cost of producing the report.
// RU: Cost - оценка стоимости подготовки отчета.
type Cost struct {
	Amount   float64 `json:"amount"`
	Currency string  `json:"currency"`
}

// EN: Citation is an external (URL, RetrievedAt, Quote) or an internal (Location as path:line, Quote) citation.
// RU: Citation - внешняя (URL, RetrievedAt, Quote) или внутренняя (Location как path:line, Quote) цитата.
type Citation struct {
	URL         string `json:"url,omitempty"`
	RetrievedAt string `json:"retrieved_at,omitempty"`
	Location    string `json:"location,omitempty"`
	Quote       string `json:"quote"`
}

// EN: Finding is one claim with its citations.
// RU: Finding - одно утверждение с его цитатами.
type Finding struct {
	Claim      string     `json:"claim"`
	Citations  []Citation `json:"citations"`
	Confidence Confidence `json:"confidence"`
	Unverified bool       `json:"unverified,omitempty"`
}

// EN: Report is the research report.
// RU: Report - отчет об исследовании.
type Report struct {
	Question       string    `json:"question"`
	ShortAnswer    string    `json:"short_answer"`
	Created        string    `json:"created"`
	Findings       []Finding `json:"findings"`
	Gaps           []string  `json:"gaps"`
	Contradictions []string  `json:"contradictions"`
	Providers      []string  `json:"providers"`
	EstimatedCost  Cost      `json:"estimated_cost"`
}
