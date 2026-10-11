package report

import (
	"errors"
	"fmt"
	"strconv"
	"strings"
)

const (
	// EN: indent prefixes every line of a value; a value line can never be mistaken for a heading or a label.
	// RU: indent предваряет каждую строку значения; строку значения нельзя принять за заголовок или метку.
	indent = "    "
	// EN: Headings and labels of the Markdown layout.
	// RU: Заголовки и метки Markdown-раскладки.
	headTitle          = "# Research report"
	headQuestion       = "## Question"
	headShortAnswer    = "## Short answer"
	headCreated        = "## Created"
	headFindings       = "## Findings"
	headGaps           = "## Gaps"
	headContradictions = "## Contradictions"
	headProviders      = "## Providers"
	headCost           = "## Estimated cost"
	labelClaim         = "Claim:"
	labelConfidence    = "Confidence:"
	labelUnverified    = "Unverified:"
	labelURL           = "URL:"
	labelRetrievedAt   = "Retrieved at:"
	labelLocation      = "Location:"
	labelQuote         = "Quote:"
	labelAmount        = "Amount:"
	labelCurrency      = "Currency:"
	// EN: Numbered headings take their number after the prefix.
	// RU: Нумерованные заголовки получают номер после префикса.
	prefixFinding       = "### Finding "
	prefixCitation      = "#### Citation "
	prefixGap           = "### Gap "
	prefixContradiction = "### Contradiction "
	prefixProvider      = "### Provider "
)

// EN: ErrMarkdown marks a document that is not the Markdown form of a report.
// RU: ErrMarkdown помечает документ, не являющийся Markdown-формой отчета.
var ErrMarkdown = errors.New("not a report document")

// EN: Render returns the deterministic Markdown form of a valid report. Every value is written as an indented block, one
// EN: line of the value per line of the document, so that any text survives the round trip through Parse unchanged.
// RU: Render возвращает детерминированную Markdown-форму допустимого отчета. Каждое значение записывается отступным
// RU: блоком, строка значения на строку документа, поэтому любой текст проходит через Parse без изменений.
func Render(r Report) (string, error) {
	if err := ValidateReport(r); err != nil {
		return "", err
	}
	r = r.normalized()
	var w writer
	w.head(headTitle)
	w.block(headQuestion, r.Question)
	w.block(headShortAnswer, r.ShortAnswer)
	w.block(headCreated, r.Created)
	w.head(headFindings)
	for i, f := range r.Findings {
		w.head(prefixFinding + strconv.Itoa(i+1))
		w.block(labelClaim, f.Claim)
		w.block(labelConfidence, string(f.Confidence))
		if f.Unverified {
			w.block(labelUnverified, "true")
		}
		for j, c := range f.Citations {
			w.head(prefixCitation + strconv.Itoa(j+1))
			if c.URL != "" {
				w.block(labelURL, c.URL)
				w.block(labelRetrievedAt, c.RetrievedAt)
			} else {
				w.block(labelLocation, c.Location)
			}
			w.block(labelQuote, c.Quote)
		}
	}
	w.list(headGaps, prefixGap, r.Gaps)
	w.list(headContradictions, prefixContradiction, r.Contradictions)
	w.list(headProviders, prefixProvider, r.Providers)
	w.head(headCost)
	w.block(labelAmount, formatAmount(r.EstimatedCost.Amount))
	w.block(labelCurrency, r.EstimatedCost.Currency)
	return w.sb.String(), nil
}

// EN: formatAmount writes a number in the shortest decimal form that reads back to the same value.
// RU: formatAmount записывает число в кратчайшей десятичной форме, читаемой обратно в то же значение.
func formatAmount(v float64) string { return strconv.FormatFloat(v, 'f', -1, 64) }

// EN: writer builds the document.
// RU: writer строит документ.
type writer struct{ sb strings.Builder }

// EN: head writes a heading or label without a value.
// RU: head записывает заголовок или метку без значения.
func (w *writer) head(text string) {
	w.sb.WriteString(text)
	w.sb.WriteString("\n\n")
}

// EN: block writes a heading or label followed by an indented value.
// RU: block записывает заголовок или метку и следующее за ней отступное значение.
func (w *writer) block(head, value string) {
	w.head(head)
	for _, line := range strings.Split(value, "\n") {
		w.sb.WriteString(indent)
		w.sb.WriteString(line)
		w.sb.WriteString("\n")
	}
	w.sb.WriteString("\n")
}

// EN: list writes a section heading and one numbered block per item.
// RU: list записывает заголовок раздела и по одному нумерованному блоку на элемент.
func (w *writer) list(head, prefix string, items []string) {
	w.head(head)
	for i, item := range items {
		w.block(prefix+strconv.Itoa(i+1), item)
	}
}

// EN: Parse reads the Markdown form back; a leading frontmatter block is accepted and ignored. The result is checked
// EN: with ValidateReport, so a document edited into an invalid report is refused like the JSON form of it.
// RU: Parse читает Markdown-форму обратно; ведущий блок frontmatter допускается и игнорируется. Результат проверяется
// RU: через ValidateReport, поэтому документ, исправленный до недопустимого отчета, отклоняется как и его JSON-форма.
func Parse(text string) (Report, error) {
	body, err := stripFrontmatter(text)
	if err != nil {
		return Report{}, err
	}
	items, err := tokenize(body)
	if err != nil {
		return Report{}, err
	}
	p := &parser{items: items}
	r, err := p.report()
	if err != nil {
		return Report{}, err
	}
	if err := ValidateReport(r); err != nil {
		return Report{}, err
	}
	return r, nil
}

// EN: stripFrontmatter removes a leading block between two lines of three hyphens.
// RU: stripFrontmatter удаляет ведущий блок между двумя строками из трех дефисов.
func stripFrontmatter(text string) (string, error) {
	const fence = "---\n"
	rest, ok := strings.CutPrefix(text, fence)
	if !ok {
		return text, nil
	}
	if after, closed := strings.CutPrefix(rest, fence); closed {
		return after, nil
	}
	_, after, closed := strings.Cut(rest, "\n"+fence)
	if !closed {
		return "", fmt.Errorf("frontmatter is not closed: %w", ErrMarkdown)
	}
	return after, nil
}

// EN: item is a heading or label line with the lines of its indented value.
// RU: item - строка заголовка или метки со строками ее отступного значения.
type item struct {
	head    string
	body    []string
	hasBody bool
}

// EN: tokenize splits the document into items; empty lines separate, every other line starts an item or belongs to the
// EN: value of the previous one.
// RU: tokenize делит документ на элементы; пустые строки разделяют, остальные строки начинают элемент или входят в
// RU: значение предыдущего.
func tokenize(text string) ([]item, error) {
	var items []item
	for n, line := range strings.Split(text, "\n") {
		switch {
		case line == "":
			continue
		case strings.HasPrefix(line, indent):
			if len(items) == 0 {
				return nil, fmt.Errorf("line %d: value without a heading: %w", n+1, ErrMarkdown)
			}
			last := &items[len(items)-1]
			last.body = append(last.body, line[len(indent):])
			last.hasBody = true
		case line[0] == ' ' || line[0] == '\t':
			return nil, fmt.Errorf("line %d: unexpected indentation: %w", n+1, ErrMarkdown)
		default:
			items = append(items, item{head: line})
		}
	}
	return items, nil
}

// EN: parser walks the items in the order Render writes them.
// RU: parser проходит элементы в порядке, в котором их пишет Render.
type parser struct {
	items []item
	pos   int
}

// EN: next returns the current item and whether there is one.
// RU: next возвращает текущий элемент и признак его наличия.
func (p *parser) next() (item, bool) {
	if p.pos >= len(p.items) {
		return item{}, false
	}
	return p.items[p.pos], true
}

// EN: peekHead reports whether the current item has the given heading.
// RU: peekHead сообщает, имеет ли текущий элемент заданный заголовок.
func (p *parser) peekHead(head string) bool {
	it, ok := p.next()
	return ok && it.head == head
}

// EN: take consumes the item with the given heading; wantBody tells whether it must carry a value.
// RU: take поглощает элемент с заданным заголовком; wantBody говорит, обязано ли у него быть значение.
func (p *parser) take(head string, wantBody bool) (string, error) {
	it, ok := p.next()
	if !ok {
		return "", fmt.Errorf("%q is missing: %w", head, ErrMarkdown)
	}
	if it.head != head || it.hasBody != wantBody {
		return "", fmt.Errorf("expected %q, found %q: %w", head, echo(it.head), ErrMarkdown)
	}
	p.pos++
	return strings.Join(it.body, "\n"), nil
}

// EN: report reads the whole document.
// RU: report читает весь документ.
func (p *parser) report() (Report, error) {
	r := Report{Findings: []Finding{}}
	if _, err := p.take(headTitle, false); err != nil {
		return Report{}, err
	}
	var err error
	if r.Question, err = p.take(headQuestion, true); err != nil {
		return Report{}, err
	}
	if r.ShortAnswer, err = p.take(headShortAnswer, true); err != nil {
		return Report{}, err
	}
	if r.Created, err = p.take(headCreated, true); err != nil {
		return Report{}, err
	}
	if _, err = p.take(headFindings, false); err != nil {
		return Report{}, err
	}
	for n := 1; p.peekHead(prefixFinding + strconv.Itoa(n)); n++ {
		f, ferr := p.finding(n)
		if ferr != nil {
			return Report{}, ferr
		}
		r.Findings = append(r.Findings, f)
	}
	if r.Gaps, err = p.list(headGaps, prefixGap); err != nil {
		return Report{}, err
	}
	if r.Contradictions, err = p.list(headContradictions, prefixContradiction); err != nil {
		return Report{}, err
	}
	if r.Providers, err = p.list(headProviders, prefixProvider); err != nil {
		return Report{}, err
	}
	if err = p.cost(&r); err != nil {
		return Report{}, err
	}
	if it, more := p.next(); more {
		return Report{}, fmt.Errorf("unexpected %q after the report: %w", echo(it.head), ErrMarkdown)
	}
	return r, nil
}

// EN: finding reads finding number n.
// RU: finding читает находку номер n.
func (p *parser) finding(n int) (Finding, error) {
	f := Finding{Citations: []Citation{}}
	if _, err := p.take(prefixFinding+strconv.Itoa(n), false); err != nil {
		return Finding{}, err
	}
	var err error
	if f.Claim, err = p.take(labelClaim, true); err != nil {
		return Finding{}, err
	}
	level, err := p.take(labelConfidence, true)
	if err != nil {
		return Finding{}, err
	}
	f.Confidence = Confidence(level)
	if p.peekHead(labelUnverified) {
		flag, uerr := p.take(labelUnverified, true)
		if uerr != nil || flag != "true" {
			return Finding{}, fmt.Errorf("%s must be true: %w", labelUnverified, ErrMarkdown)
		}
		f.Unverified = true
	}
	for m := 1; p.peekHead(prefixCitation + strconv.Itoa(m)); m++ {
		c, cerr := p.citation(m)
		if cerr != nil {
			return Finding{}, cerr
		}
		f.Citations = append(f.Citations, c)
	}
	return f, nil
}

// EN: citation reads citation number m: external when it starts with a URL, internal when it starts with a location.
// RU: citation читает цитату номер m: внешнюю, если она начинается с URL, внутреннюю, если с расположения.
func (p *parser) citation(m int) (Citation, error) {
	var c Citation
	if _, err := p.take(prefixCitation+strconv.Itoa(m), false); err != nil {
		return Citation{}, err
	}
	var err error
	if p.peekHead(labelURL) {
		if c.URL, err = p.take(labelURL, true); err != nil {
			return Citation{}, err
		}
		if c.RetrievedAt, err = p.take(labelRetrievedAt, true); err != nil {
			return Citation{}, err
		}
	} else if c.Location, err = p.take(labelLocation, true); err != nil {
		return Citation{}, err
	}
	if c.Quote, err = p.take(labelQuote, true); err != nil {
		return Citation{}, err
	}
	return c, nil
}

// EN: list reads a section of numbered text items.
// RU: list читает раздел нумерованных текстовых элементов.
func (p *parser) list(head, prefix string) ([]string, error) {
	out := []string{}
	if _, err := p.take(head, false); err != nil {
		return nil, err
	}
	for n := 1; p.peekHead(prefix + strconv.Itoa(n)); n++ {
		value, err := p.take(prefix+strconv.Itoa(n), true)
		if err != nil {
			return nil, err
		}
		out = append(out, value)
	}
	return out, nil
}

// EN: cost reads the estimated cost section.
// RU: cost читает раздел оценки стоимости.
func (p *parser) cost(r *Report) error {
	if _, err := p.take(headCost, false); err != nil {
		return err
	}
	amount, err := p.take(labelAmount, true)
	if err != nil {
		return err
	}
	if r.EstimatedCost.Amount, err = strconv.ParseFloat(amount, 64); err != nil {
		return fmt.Errorf("%s %q is not a number: %w", labelAmount, echo(amount), ErrMarkdown)
	}
	if r.EstimatedCost.Currency, err = p.take(labelCurrency, true); err != nil {
		return err
	}
	return nil
}
