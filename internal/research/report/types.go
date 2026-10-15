// EN: Package report defines the research report contract: schema validation, Markdown rendering,
// EN: citation verification and persistence.
// RU: Пакет report задает контракт отчета об исследовании: проверку по схеме, рендеринг в Markdown,
// RU: проверку цитат и сохранение.
package report

import (
	"errors"
	"strings"
	"unicode/utf8"
)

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

// EN: Valid reports whether the level is low, medium or high.
// RU: Valid сообщает, является ли уровень low, medium или high.
func (c Confidence) Valid() bool {
	return c == ConfidenceLow || c == ConfidenceMedium || c == ConfidenceHigh
}

// EN: normalized returns a copy in which absent lists are empty lists, the form JSON requires.
// RU: normalized возвращает копию, где отсутствующие списки заменены пустыми, как требует JSON.
func (r Report) normalized() Report {
	out := r
	out.Findings = make([]Finding, len(r.Findings))
	for i, f := range r.Findings {
		if f.Citations == nil {
			f.Citations = []Citation{}
		}
		out.Findings[i] = f
	}
	for _, list := range []*[]string{&out.Gaps, &out.Contradictions, &out.Providers} {
		if *list == nil {
			*list = []string{}
		}
	}
	return out
}

// EN: clone returns a copy that shares no storage with the report.
// RU: clone возвращает копию, не разделяющую память с отчетом.
func (r Report) clone() Report {
	out := r
	out.Findings = make([]Finding, len(r.Findings))
	for i, f := range r.Findings {
		f.Citations = append([]Citation{}, f.Citations...)
		out.Findings[i] = f
	}
	out.Gaps = append([]string{}, r.Gaps...)
	out.Contradictions = append([]string{}, r.Contradictions...)
	out.Providers = append([]string{}, r.Providers...)
	return out
}

// EN: echo shortens an untrusted string before an error message repeats it.
// RU: echo сокращает недоверенную строку перед тем, как сообщение об ошибке ее повторит.
func echo(s string) string {
	if utf8.RuneCountInString(s) <= maxEchoRunes {
		return s
	}
	return string([]rune(s)[:maxEchoRunes]) + "..."
}

// EN: ParseLocation splits an internal citation location "path:line" into the path and the 1-based line; ok is false
// EN: for an empty path, a path with a line break, or a line that is not a positive decimal number without leading zeros.
// RU: ParseLocation делит расположение внутренней цитаты "path:line" на путь и строку с нумерацией с 1; ok равно false
// RU: для пустого пути, пути с переводом строки и строки, не являющейся положительным десятичным числом без ведущих нулей.
func ParseLocation(location string) (path string, line int, ok bool) {
	const maxLineDigits = 9
	i := strings.LastIndexByte(location, ':')
	if i <= 0 || strings.ContainsRune(location[:i], '\n') {
		return "", 0, false
	}
	digits := location[i+1:]
	if digits == "" || len(digits) > maxLineDigits || digits[0] == '0' {
		return "", 0, false
	}
	for _, d := range []byte(digits) {
		if d < '0' || d > '9' {
			return "", 0, false
		}
		line = line*10 + int(d-'0')
	}
	return location[:i], line, true
}
