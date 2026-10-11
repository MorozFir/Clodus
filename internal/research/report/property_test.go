package report_test

import (
	"context"
	"fmt"
	"math/rand"
	"strings"
	"testing"
	"testing/fstest"
	"unicode"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/report"
)

// EN: textPieces are fragments that a Markdown layout may mangle; generated strings are concatenations of them.
// RU: textPieces - фрагменты, которые Markdown-раскладка может исказить; сгенерированные строки склеены из них.
var textPieces = []string{
	"a", "B", "word", " ", "  ", "\n", "\t", "\r\n", "#", "---", "```", "|", "> ", "- ", "1. ", "*", "_", "[x](y)",
	"\\", "\"", "'", ":", "é", "Б", "日本", "🚀", "<b>", "&amp;", " ", "~~", "$", "%",
}

func genText(rng *rand.Rand) string {
	var sb strings.Builder
	for range 1 + rng.Intn(8) {
		sb.WriteString(textPieces[rng.Intn(len(textPieces))])
	}
	return sb.String()
}

func genList(rng *rand.Rand) []string {
	out := make([]string, rng.Intn(4))
	for i := range out {
		out[i] = genText(rng)
	}
	return out
}

var timestamps = []string{"2026-10-11T09:30:00Z", "2026-01-02T03:04:05+03:00", "2025-12-31T23:59:59.123456789Z", "2026-10-11T09:30:00-07:00"}

func genCitation(rng *rand.Rand) report.Citation {
	if rng.Intn(2) == 0 {
		return report.Citation{
			URL:         fmt.Sprintf("https://example.test/%d?q=%s", rng.Intn(1000), genText(rng)),
			RetrievedAt: timestamps[rng.Intn(len(timestamps))],
			Quote:       genText(rng),
		}
	}
	return report.Citation{Location: fmt.Sprintf("internal/pkg%d/file_%d.go:%d", rng.Intn(5), rng.Intn(5), 1+rng.Intn(5000)), Quote: genText(rng)}
}

func genReport(rng *rand.Rand) report.Report {
	levels := []report.Confidence{report.ConfidenceLow, report.ConfidenceMedium, report.ConfidenceHigh}
	r := report.Report{
		Question:       genText(rng),
		ShortAnswer:    genText(rng),
		Created:        timestamps[rng.Intn(len(timestamps))],
		Findings:       make([]report.Finding, rng.Intn(6)),
		Gaps:           genList(rng),
		Contradictions: genList(rng),
		Providers:      genList(rng),
		EstimatedCost:  report.Cost{Amount: []float64{0, 1e-9, 0.004, 1234.5678, rng.Float64() * 100}[rng.Intn(5)], Currency: []string{"USD", "EUR", "€"}[rng.Intn(3)]},
	}
	for i := range r.Findings {
		f := report.Finding{Claim: genText(rng), Confidence: levels[rng.Intn(len(levels))], Citations: []report.Citation{}}
		if rng.Intn(5) == 0 {
			f.Unverified = true
		} else {
			for range 1 + rng.Intn(3) {
				f.Citations = append(f.Citations, genCitation(rng))
			}
		}
		r.Findings[i] = f
	}
	return r
}

// EN: For any valid report, Parse(Render(r)) SHALL equal r and Render(r) SHALL be byte-identical on repeated calls.
// RU: Для любого допустимого отчета Parse(Render(r)) РАВЕН r, а повторные вызовы Render(r) дают одинаковые байты.
func TestRender_PropertyParseOfRenderEqualsReport(t *testing.T) {
	rng := rand.New(rand.NewSource(20261011))
	for iteration := range 150 {
		r := genReport(rng)
		require.NoError(t, report.ValidateReport(r), "iteration %d: generated report %s", iteration, reportJSON(t, r))

		first, err := report.Render(r)
		require.NoError(t, err, "iteration %d", iteration)
		second, err := report.Render(r)
		require.NoError(t, err)
		parsed, err := report.Parse(first)

		require.NoError(t, err, "iteration %d: %q", iteration, first)
		assert.Equal(t, first, second, "iteration %d: repeated renders differ", iteration)
		assert.JSONEq(t, string(reportJSON(t, r)), string(reportJSON(t, parsed)), "iteration %d", iteration)
	}
}

var (
	wordAlphabet = []rune("abcdeXYZéÉпПрРя9")
	separators   = []string{" ", "  ", "\n", "\t", " ", " \n ", "\r\n", "\t\t \n"}
)

func genWords(rng *rand.Rand, n int) []string {
	words := make([]string, n)
	for i := range words {
		runes := make([]rune, 1+rng.Intn(6))
		for j := range runes {
			runes[j] = wordAlphabet[rng.Intn(len(wordAlphabet))]
		}
		words[i] = string(runes)
	}
	return words
}

func joinWithSeparators(rng *rand.Rand, words []string) string {
	var sb strings.Builder
	for i, w := range words {
		if i > 0 {
			sb.WriteString(separators[rng.Intn(len(separators))])
		}
		sb.WriteString(w)
	}
	return sb.String()
}

func randomCase(rng *rand.Rand, s string) string {
	return strings.Map(func(r rune) rune {
		if rng.Intn(2) == 0 {
			return unicode.ToUpper(r)
		}
		return unicode.ToLower(r)
	}, s)
}

// EN: For any text and any run of its words, rewritten with arbitrary case and whitespace runs, the quote SHALL be found.
// RU: Для любого текста и любой последовательности его слов, переписанной с произвольным регистром и пробельными
// RU: промежутками, цитата ДОЛЖНА быть найдена.
func TestVerify_PropertyNormalizedSubstringIsFound(t *testing.T) {
	rng := rand.New(rand.NewSource(20261012))
	for iteration := range 200 {
		words := genWords(rng, 3+rng.Intn(20))
		text := separators[rng.Intn(len(separators))] + joinWithSeparators(rng, words) + separators[rng.Intn(len(separators))]
		from := rng.Intn(len(words))
		to := from + 1 + rng.Intn(len(words)-from)
		quote := randomCase(rng, joinWithSeparators(rng, words[from:to]))
		src := newMapSource(map[string]report.Page{urlGoBlog: {Text: text}})

		res, err := report.Verify(context.Background(), externalReport(quote), report.VerifyOptions{Source: src})

		require.NoError(t, err, "iteration %d", iteration)
		assert.Empty(t, res.Failures, "iteration %d: text %q quote %q", iteration, text, quote)

		broken := quote + " qq-missing"
		res, err = report.Verify(context.Background(), externalReport(broken), report.VerifyOptions{Source: src})

		require.NoError(t, err, "iteration %d", iteration)
		assert.Len(t, res.Failures, 1, "iteration %d: a quote with a foreign word is not found", iteration)
	}
}

// EN: For any report and any set of failing citations, Verify with Fix SHALL return a report that passes ValidateReport
// EN: and contains no failing citation.
// RU: Для любого отчета и любого набора отказавших цитат Verify с Fix ВОЗВРАЩАЕТ отчет, проходящий ValidateReport и не
// RU: содержащий отказавших цитат.
func TestVerify_PropertyFixLeavesAValidReportWithoutFailingCitations(t *testing.T) {
	const goodURL = "https://good.example.test/page"
	src := newMapSource(map[string]report.Page{goodURL: {Text: "alpha beta gamma delta"}})
	files := fstest.MapFS{"src/a.txt": {Data: []byte("one alpha\ntwo beta\nthree gamma\n")}}
	type kind struct {
		citation report.Citation
		fails    bool
	}
	kinds := []kind{
		{report.Citation{URL: goodURL, RetrievedAt: "2026-10-11T09:20:00Z", Quote: "beta GAMMA"}, false},
		{report.Citation{URL: goodURL, RetrievedAt: "2026-10-11T09:20:00Z", Quote: "epsilon"}, true},
		{report.Citation{URL: "https://never.example.test/", RetrievedAt: "2026-10-11T09:20:00Z", Quote: "alpha"}, true},
		{report.Citation{Location: "src/a.txt:2", Quote: "two beta"}, false},
		{report.Citation{Location: "src/a.txt:2", Quote: "absent"}, true},
		{report.Citation{Location: "src/missing.txt:1", Quote: "one"}, true},
		{report.Citation{Location: "../src/a.txt:1", Quote: "one"}, true},
	}
	rng := rand.New(rand.NewSource(20261013))
	for iteration := range 200 {
		in := sampleReport()
		in.Findings = make([]report.Finding, 1+rng.Intn(5))
		wantFailures := 0
		for i := range in.Findings {
			f := report.Finding{Claim: fmt.Sprintf("claim %d", i), Confidence: report.ConfidenceMedium, Unverified: rng.Intn(6) == 0}
			f.Citations = make([]report.Citation, 1+rng.Intn(4))
			for j := range f.Citations {
				k := kinds[rng.Intn(len(kinds))]
				f.Citations[j] = k.citation
				if k.fails {
					wantFailures++
				}
			}
			in.Findings[i] = f
		}
		require.NoError(t, report.ValidateReport(in), "iteration %d: the input is valid", iteration)

		res, err := report.Verify(context.Background(), in, report.VerifyOptions{Source: src, Files: files, Fix: true})

		require.NoError(t, err, "iteration %d", iteration)
		assert.Len(t, res.Failures, wantFailures, "iteration %d", iteration)
		require.NoError(t, report.ValidateReport(res.Report), "iteration %d: the fixed report is valid", iteration)
		require.Len(t, res.Report.Findings, len(in.Findings))
		kept := 0
		for i, f := range res.Report.Findings {
			assert.Equal(t, in.Findings[i].Claim, f.Claim)
			kept += len(f.Citations)
		}
		total := 0
		for _, f := range in.Findings {
			total += len(f.Citations)
		}
		assert.Equal(t, total-wantFailures, kept, "iteration %d: exactly the failing citations are removed", iteration)
		again, err := report.Verify(context.Background(), res.Report, report.VerifyOptions{Source: src, Files: files})
		require.NoError(t, err)
		assert.Empty(t, again.Failures, "iteration %d: no failing citation remains", iteration)
	}
}
