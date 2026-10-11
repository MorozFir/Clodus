package report

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"sort"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/google/jsonschema-go/jsonschema"

	"github.com/MorozFir/clodus/internal/research/schema"
)

const (
	// EN: maxViolations bounds the number of violations reported for one report.
	// RU: maxViolations ограничивает число нарушений, сообщаемых для одного отчета.
	maxViolations = 100
	// EN: maxEchoRunes bounds the part of an untrusted string that an error message repeats.
	// RU: maxEchoRunes ограничивает часть недоверенной строки, повторяемую в тексте ошибки.
	maxEchoRunes = 80
	// EN: pathReport is the path of a violation that concerns the report as a whole.
	// RU: pathReport - путь нарушения, относящегося к отчету в целом.
	pathReport = "report"
)

// EN: Violation is one validation problem; Path locates it, for example findings[1] or findings[0].citations[2].
// RU: Violation - одно нарушение; Path указывает место, например findings[1] или findings[0].citations[2].
type Violation struct {
	Path    string `json:"path"`
	Message string `json:"message"`
}

// EN: ValidationError lists every violation found in a report.
// RU: ValidationError перечисляет все нарушения, найденные в отчете.
type ValidationError struct {
	Violations []Violation
}

// EN: Error joins the violations into one text.
// RU: Error объединяет нарушения в один текст.
func (e *ValidationError) Error() string {
	parts := make([]string, 0, len(e.Violations))
	for _, v := range e.Violations {
		parts = append(parts, fmt.Sprintf("%s: %s", v.Path, v.Message))
	}
	return "invalid report: " + strings.Join(parts, "; ")
}

// EN: reportSchema compiles the embedded schema once.
// RU: reportSchema один раз компилирует встроенную схему.
var reportSchema = sync.OnceValues(func() (*jsonschema.Resolved, error) {
	var s jsonschema.Schema
	if err := json.Unmarshal(schema.ReportSchema, &s); err != nil {
		return nil, fmt.Errorf("decode report schema: %w", err)
	}
	resolved, err := s.Resolve(nil)
	if err != nil {
		return nil, fmt.Errorf("resolve report schema: %w", err)
	}
	return resolved, nil
})

// EN: Validate decodes report JSON strictly and checks it; every problem is reported as *ValidationError.
// EN: The checks are the embedded JSON Schema plus the rules a schema cannot state: timestamps, and a finding without
// EN: citations that is not marked unverified.
// RU: Validate строго декодирует JSON отчета и проверяет его; любая проблема возвращается как *ValidationError.
// RU: Проверки: встроенная JSON Schema и правила, которые схема выразить не может: время и находка без цитат,
// RU: не помеченная как unverified.
func Validate(data []byte) (Report, error) {
	dec := json.NewDecoder(bytes.NewReader(data))
	var doc any
	if err := dec.Decode(&doc); err != nil {
		return Report{}, invalid(pathReport, "not a JSON document: "+echo(err.Error()))
	}
	if _, err := dec.Token(); !errors.Is(err, io.EOF) {
		return Report{}, invalid(pathReport, "unexpected data after the JSON document")
	}
	c := &collector{}
	c.document(doc)
	// EN: the schema is the contract; it must agree with the explicit checks, and a disagreement is still a violation.
	// RU: схема - это контракт; она обязана согласоваться с явными проверками, а расхождение все равно нарушение.
	resolved, err := reportSchema()
	if err != nil {
		return Report{}, fmt.Errorf("validate report: %w", err)
	}
	if serr := resolved.Validate(doc); serr != nil && len(c.out) == 0 {
		c.add(pathReport, "does not match the report schema: %s", echo(serr.Error()))
	}
	if len(c.out) > 0 {
		return Report{}, &ValidationError{Violations: c.out}
	}
	var r Report
	if err := json.Unmarshal(data, &r); err != nil {
		return Report{}, fmt.Errorf("decode validated report: %w", err)
	}
	return r, nil
}

// EN: ValidateReport checks a decoded report with the same rules as Validate.
// RU: ValidateReport проверяет разобранный отчет по тем же правилам, что и Validate.
func ValidateReport(r Report) error {
	data, err := json.Marshal(r.normalized())
	if err != nil {
		return invalid(pathReport, "cannot be encoded as JSON: "+echo(err.Error()))
	}
	_, err = Validate(data)
	return err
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

// EN: invalid builds a ValidationError of one violation.
// RU: invalid строит ValidationError из одного нарушения.
func invalid(path, message string) error {
	return &ValidationError{Violations: []Violation{{Path: path, Message: message}}}
}

// EN: echo shortens an untrusted string before an error message repeats it.
// RU: echo сокращает недоверенную строку перед тем, как сообщение об ошибке ее повторит.
func echo(s string) string {
	if utf8.RuneCountInString(s) <= maxEchoRunes {
		return s
	}
	return string([]rune(s)[:maxEchoRunes]) + "..."
}

// EN: collector gathers the violations of one document.
// RU: collector собирает нарушения одного документа.
type collector struct {
	out []Violation
}

// EN: add records a violation; once maxViolations is reached one more entry says that the rest is omitted.
// RU: add записывает нарушение; по достижении maxViolations одна запись сообщает, что остальные опущены.
func (c *collector) add(path, format string, args ...any) {
	switch {
	case len(c.out) < maxViolations:
		c.out = append(c.out, Violation{Path: path, Message: fmt.Sprintf(format, args...)})
	case len(c.out) == maxViolations:
		c.out = append(c.out, Violation{Path: pathReport, Message: "further violations are omitted"})
	}
}

// EN: join appends a field name to a path.
// RU: join добавляет имя поля к пути.
func join(path, field string) string {
	if path == "" {
		return field
	}
	return path + "." + field
}

// EN: document checks the top level of the report.
// RU: document проверяет верхний уровень отчета.
func (c *collector) document(doc any) {
	obj, ok := doc.(map[string]any)
	if !ok {
		c.add(pathReport, "must be a JSON object")
		return
	}
	c.unknownFields("", obj, "question", "short_answer", "created", "findings", "gaps", "contradictions", "providers", "estimated_cost")
	c.text("", obj, "question")
	c.text("", obj, "short_answer")
	if created, ok := c.text("", obj, "created"); ok {
		c.timestamp("created", created)
	}
	if items, ok := c.list("", obj, "findings"); ok {
		for i, item := range items {
			c.finding(fmt.Sprintf("findings[%d]", i), item)
		}
	}
	for _, key := range []string{"gaps", "contradictions", "providers"} {
		if items, ok := c.list("", obj, key); ok {
			for i, item := range items {
				if s, isString := item.(string); !isString || s == "" {
					c.add(fmt.Sprintf("%s[%d]", key, i), "must be a non-empty string")
				}
			}
		}
	}
	c.cost(obj)
}

// EN: cost checks estimated_cost.
// RU: cost проверяет estimated_cost.
func (c *collector) cost(obj map[string]any) {
	raw, present := obj["estimated_cost"]
	if !present {
		c.add("estimated_cost", "required property is missing")
		return
	}
	cost, ok := raw.(map[string]any)
	if !ok {
		c.add("estimated_cost", "must be an object")
		return
	}
	c.unknownFields("estimated_cost", cost, "amount", "currency")
	switch amount, present := cost["amount"]; {
	case !present:
		c.add("estimated_cost.amount", "required property is missing")
	default:
		if v, isNumber := amount.(float64); !isNumber || v < 0 {
			c.add("estimated_cost.amount", "must be a number that is not negative")
		}
	}
	c.text("estimated_cost", cost, "currency")
}

// EN: finding checks one finding.
// RU: finding проверяет одну находку.
func (c *collector) finding(path string, raw any) {
	obj, ok := raw.(map[string]any)
	if !ok {
		c.add(path, "must be an object")
		return
	}
	c.unknownFields(path, obj, "claim", "citations", "confidence", "unverified")
	claim, _ := c.text(path, obj, "claim")
	switch level, present := obj["confidence"]; {
	case !present:
		c.add(join(path, "confidence"), "required property is missing")
	default:
		if s, isString := level.(string); !isString || (Confidence(s) != ConfidenceLow && Confidence(s) != ConfidenceMedium && Confidence(s) != ConfidenceHigh) {
			c.add(join(path, "confidence"), "must be one of low, medium, high")
		}
	}
	unverified := false
	if raw, present := obj["unverified"]; present {
		if b, isBool := raw.(bool); isBool {
			unverified = b
		} else {
			c.add(join(path, "unverified"), "must be a boolean")
		}
	}
	citations, ok := c.list(path, obj, "citations")
	if !ok {
		return
	}
	if len(citations) == 0 && !unverified {
		c.add(path, "finding has no citations and is not marked unverified: claim %q", echo(claim))
	}
	for i, item := range citations {
		c.citation(fmt.Sprintf("%s.citations[%d]", path, i), item)
	}
}

// EN: citation checks one citation: either external (url, retrieved_at, quote) or internal (location, quote).
// RU: citation проверяет одну цитату: внешнюю (url, retrieved_at, quote) или внутреннюю (location, quote).
func (c *collector) citation(path string, raw any) {
	obj, ok := raw.(map[string]any)
	if !ok {
		c.add(path, "must be an object")
		return
	}
	_, hasURL := obj["url"]
	_, hasLocation := obj["location"]
	switch {
	case hasURL == hasLocation:
		c.add(path, "must be either an external citation (url, retrieved_at, quote) or an internal one (location, quote)")
	case hasURL:
		c.unknownFields(path, obj, "url", "retrieved_at", "quote")
		c.text(path, obj, "url")
		if at, ok := c.text(path, obj, "retrieved_at"); ok {
			c.timestamp(join(path, "retrieved_at"), at)
		}
		c.text(path, obj, "quote")
	default:
		c.unknownFields(path, obj, "location", "quote")
		if loc, ok := c.text(path, obj, "location"); ok {
			if _, _, valid := ParseLocation(loc); !valid {
				c.add(join(path, "location"), "must be path:line with a line of 1 or more")
			}
		}
		c.text(path, obj, "quote")
	}
}

// EN: text reads a required non-empty string property and reports a violation when it is absent or malformed.
// RU: text читает обязательное непустое строковое свойство и сообщает о нарушении, если оно отсутствует или неверно.
func (c *collector) text(path string, obj map[string]any, key string) (string, bool) {
	raw, present := obj[key]
	if !present {
		c.add(join(path, key), "required property is missing")
		return "", false
	}
	s, ok := raw.(string)
	if !ok || s == "" {
		c.add(join(path, key), "must be a non-empty string")
		return "", false
	}
	return s, true
}

// EN: list reads a required array property.
// RU: list читает обязательное свойство-массив.
func (c *collector) list(path string, obj map[string]any, key string) ([]any, bool) {
	raw, present := obj[key]
	if !present {
		c.add(join(path, key), "required property is missing")
		return nil, false
	}
	items, ok := raw.([]any)
	if !ok {
		c.add(join(path, key), "must be an array")
		return nil, false
	}
	return items, true
}

// EN: timestamp checks an RFC 3339 date and time.
// RU: timestamp проверяет дату и время по RFC 3339.
func (c *collector) timestamp(path, value string) {
	if _, err := time.Parse(time.RFC3339, value); err != nil {
		c.add(path, "must be an RFC 3339 date and time, got %q", echo(value))
	}
}

// EN: unknownFields reports every property outside the allowed ones, in name order.
// RU: unknownFields сообщает о каждом свойстве вне разрешенных, в порядке имен.
func (c *collector) unknownFields(path string, obj map[string]any, allowed ...string) {
	var unknown []string
	for key := range obj {
		known := false
		for _, a := range allowed {
			known = known || a == key
		}
		if !known {
			unknown = append(unknown, key)
		}
	}
	sort.Strings(unknown)
	for _, key := range unknown {
		c.add(path, "unknown property %q", echo(key))
	}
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
