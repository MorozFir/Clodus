package report

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"path/filepath"
	"sort"
	"strings"
	"time"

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
		if verr := numericViolations(data, err); verr != nil {
			return Report{}, verr
		}
		return Report{}, invalid(pathReport, "not a JSON document: "+echo(err.Error()))
	}
	if _, err := dec.Token(); !errors.Is(err, io.EOF) {
		return Report{}, invalid(pathReport, "unexpected data after the JSON document")
	}
	c := &collector{}
	c.document(doc)
	// EN: the schema is the contract; it must agree with the explicit checks, and a disagreement is still a violation.
	// RU: схема - это контракт; она обязана согласоваться с явными проверками, а расхождение все равно нарушение.
	resolved, err := schema.Compiled()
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

// EN: numericViolations explains a decode failure caused by a number outside the float64 range: the document is read
// EN: again with numbers kept as text, so that the violation names the field instead of the whole report. It returns
// EN: nil when the failure has another cause.
// RU: numericViolations объясняет отказ декодирования из-за числа вне диапазона float64: документ читается заново с
// RU: числами в виде текста, поэтому нарушение называет поле, а не весь отчет. Возвращает nil, если причина другая.
func numericViolations(data []byte, cause error) error {
	var typeErr *json.UnmarshalTypeError
	if !errors.As(cause, &typeErr) {
		return nil
	}
	dec := json.NewDecoder(bytes.NewReader(data))
	dec.UseNumber()
	var doc any
	c := &collector{}
	if dec.Decode(&doc) == nil {
		c.document(doc)
	}
	if len(c.out) == 0 {
		return nil
	}
	return &ValidationError{Violations: c.out}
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

// EN: invalid builds a ValidationError of one violation.
// RU: invalid строит ValidationError из одного нарушения.
func invalid(path, message string) error {
	return &ValidationError{Violations: []Violation{{Path: path, Message: message}}}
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
				s, isString := item.(string)
				switch {
				case !isString || s == "":
					c.add(fmt.Sprintf("%s[%d]", key, i), "must be a non-empty string")
				case hasBareCR(s):
					c.add(fmt.Sprintf("%s[%d]", key, i), "must not contain a carriage return that is not followed by a line feed")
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
		if v, isNumber := number(amount); !isNumber || v < 0 {
			c.add("estimated_cost.amount", "must be a number within the float64 range that is not negative")
		}
	}
	c.text("estimated_cost", cost, "currency")
}

// EN: number reads a JSON number kept either as float64 or as text; it is false for other values and for numbers that
// EN: do not fit float64.
// RU: number читает число JSON, хранимое как float64 или как текст; возвращает false для других значений и для чисел,
// RU: не помещающихся в float64.
func number(raw any) (float64, bool) {
	switch v := raw.(type) {
	case float64:
		return v, true
	case json.Number:
		f, err := v.Float64()
		return f, err == nil
	default:
		return 0, false
	}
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
		if s, isString := level.(string); !isString || !Confidence(s).Valid() {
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
			} else if strings.HasPrefix(loc, "./") {
				c.add(join(path, "location"), "path must not start with ./; write it relative to the working directory")
			} else if !cleanLocation(loc) {
				c.add(join(path, "location"), "relative path must not have empty or . segments or .. after the first segment")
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
	if hasBareCR(s) {
		c.add(join(path, key), "must not contain a carriage return that is not followed by a line feed")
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

// EN: hasBareCR reports whether s holds a carriage return that is not followed by a line feed.
// RU: hasBareCR сообщает, содержит ли s возврат каретки, за которым не следует перевод строки.
func hasBareCR(s string) bool {
	for i := 0; i < len(s); i++ {
		if s[i] == '\r' && (i+1 == len(s) || s[i+1] != '\n') {
			return true
		}
	}
	return false
}

// EN: cleanLocation reports whether the path of a location is absolute or a clean relative path: no empty or "."
// EN: segments and no ".." segment except a leading run (Verify reports such an escape as an invalid location).
// RU: cleanLocation сообщает, что путь расположения абсолютный либо чистый относительный: без пустых сегментов и ".",
// RU: а ".." допускается только в начале (такой выход за каталог Verify сообщает как недопустимое расположение).
func cleanLocation(location string) bool {
	path, _, ok := ParseLocation(location)
	if !ok {
		return false
	}
	if filepath.IsAbs(path) {
		return true
	}
	segments := strings.Split(path, "/")
	for len(segments) > 0 && segments[0] == ".." {
		segments = segments[1:]
	}
	for _, seg := range segments {
		if seg == "" || seg == "." || seg == ".." {
			return false
		}
	}
	return len(segments) > 0
}
