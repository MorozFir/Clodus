package report_test

import (
	"math/rand"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/report"
)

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

// EN: TestValidate_BareCarriageReturnIsRejectedAtItsPath checks that a lone CR in a string value is a violation at the
// EN: path of that value.
// RU: TestValidate_BareCarriageReturnIsRejectedAtItsPath проверяет, что одиночный CR в строковом значении является
// RU: нарушением по пути этого значения.
func TestValidate_BareCarriageReturnIsRejectedAtItsPath(t *testing.T) {
	tests := []struct {
		name  string
		value string
		path  string
		set   func(doc map[string]any, v string)
	}{
		{
			name: "quote in the middle", value: "first line\rsecond line", path: "findings[0].citations[0].quote",
			set: func(doc map[string]any, v string) { citationDoc(t, doc, 0, 0)["quote"] = v },
		},
		{
			name: "quote at the end", value: "first line\r", path: "findings[0].citations[0].quote",
			set: func(doc map[string]any, v string) { citationDoc(t, doc, 0, 0)["quote"] = v },
		},
		{
			name: "claim before CRLF", value: "a\r\r\nb", path: "findings[1].claim",
			set: func(doc map[string]any, v string) { findingDoc(t, doc, 1)["claim"] = v },
		},
		{
			name: "short answer", value: "short\ranswer", path: "short_answer",
			set: func(doc map[string]any, v string) { doc["short_answer"] = v },
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			data := mutatedJSON(t, func(doc map[string]any) { tt.set(doc, tt.value) })

			_, err := report.Validate(data)

			verr := requireValidationError(t, err)
			paths := make([]string, 0, len(verr.Violations))
			for _, v := range verr.Violations {
				paths = append(paths, v.Path)
			}
			assert.Contains(t, paths, tt.path)
		})
	}
}

// EN: TestRender_ValueWithLineFeedsRoundTrips checks that a valid multi-line value survives Render and Parse.
// RU: TestRender_ValueWithLineFeedsRoundTrips проверяет, что допустимое многострочное значение переживает Render и Parse.
func TestRender_ValueWithLineFeedsRoundTrips(t *testing.T) {
	r := sampleReport()
	r.Findings[0].Citations[0].Quote = "first line\nsecond line\n\n\tthird line"

	out, err := report.Render(r)
	require.NoError(t, err)
	back, err := report.Parse(out)

	require.NoError(t, err)
	assertSameJSON(t, r, back)
}

// EN: TestRender_PropertyRoundTripWithCarriageReturns checks that for any value built from line feeds, CRLF pairs, bare
// EN: CRs, tabs and hostile fragments, Render either refuses the report (bare CR) or Parse(Render(r)) equals r with its
// EN: CRLF pairs normalised to LF.
// RU: TestRender_PropertyRoundTripWithCarriageReturns проверяет, что для любого значения из переводов строки, пар CRLF,
// RU: одиночных CR, табуляций и враждебных фрагментов Render либо отклоняет отчет (одиночный CR), либо Parse(Render(r))
// RU: равен r с парами CRLF, приведенными к LF.
func TestRender_PropertyRoundTripWithCarriageReturns(t *testing.T) {
	pieces := []string{"x", "\n", "\r\n", "\r", "\t", "# Heading", "- item", "```", "---", "    ", "> quote", "a\rb"}
	rng := rand.New(rand.NewSource(20261014))
	for i := 0; i < 200; i++ {
		var b strings.Builder
		b.WriteString("x")
		for n := rng.Intn(8); n >= 0; n-- {
			b.WriteString(pieces[rng.Intn(len(pieces))])
		}
		b.WriteString("x")
		value := b.String()

		r := sampleReport()
		r.Findings[0].Citations[0].Quote = value
		out, err := report.Render(r)
		if hasBareCR(value) {
			requireValidationError(t, err)
			continue
		}
		require.NoError(t, err, "value %q", value)
		back, err := report.Parse(out)
		require.NoError(t, err, "value %q", value)
		assert.Equal(t, strings.ReplaceAll(value, "\r\n", "\n"), back.Findings[0].Citations[0].Quote, "value %q", value)
	}
}

// EN: TestParse_SavedReportWithCRLFLineEndingsEqualsTheOriginal checks that a Markdown report whose line endings were
// EN: converted to CRLF parses and loads to the same report.
// RU: TestParse_SavedReportWithCRLFLineEndingsEqualsTheOriginal проверяет, что Markdown-отчет с окончаниями строк,
// RU: преобразованными в CRLF, разбирается и загружается в тот же отчет.
func TestParse_SavedReportWithCRLFLineEndingsEqualsTheOriginal(t *testing.T) {
	original := sampleReport()
	original.Findings[0].Citations[0].Quote = "first line\nsecond line"
	text, err := report.Render(original)
	require.NoError(t, err)
	converted := strings.ReplaceAll(text, "\n", "\r\n")

	t.Run("Parse", func(t *testing.T) {
		got, err := report.Parse(converted)

		require.NoError(t, err)
		assertSameJSON(t, original, got)
	})
	t.Run("Load", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "crlf.md")
		require.NoError(t, os.WriteFile(path, []byte(converted), 0o600))

		got, err := report.Load(path)

		require.NoError(t, err)
		assertSameJSON(t, original, got)
	})
}

// EN: TestVerify_DottedCapitalIMatchesI checks that U+0130 and the letter i match in both directions.
// RU: TestVerify_DottedCapitalIMatchesI проверяет, что U+0130 и буква i совпадают в обе стороны.
func TestVerify_DottedCapitalIMatchesI(t *testing.T) {
	tests := []struct {
		name  string
		page  string
		quote string
	}{
		{name: "dotted capital on the page, i in the quote", page: "İSTANBUL is a city", quote: "istanbul"},
		{name: "i on the page, dotted capital in the quote", page: "istanbul is a city", quote: "İSTANBUL"},
		{name: "dotted capital on the page, plain capital in the quote", page: "İSTANBUL is a city", quote: "ISTANBUL"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			failures := verifyOne(t, report.Page{Text: tt.page}, tt.quote)

			assert.Empty(t, failures)
		})
	}
}

// EN: TestValidate_NonCleanRelativeLocationIsRejected checks that Validate refuses relative locations that Verify would
// EN: always call invalid.
// RU: TestValidate_NonCleanRelativeLocationIsRejected проверяет, что Validate отклоняет относительные расположения,
// RU: которые Verify всегда объявил бы недопустимыми.
func TestValidate_NonCleanRelativeLocationIsRejected(t *testing.T) {
	tests := []struct {
		name     string
		location string
	}{
		{name: "double slash", location: "a//b:1"},
		{name: "dot segment", location: "a/./b:1"},
		{name: "parent segment", location: "a/../b:1"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			data := mutatedJSON(t, func(doc map[string]any) { citationDoc(t, doc, 0, 1)["location"] = tt.location })

			_, err := report.Validate(data)

			verr := requireValidationError(t, err)
			assert.Equal(t, "findings[0].citations[1].location", verr.Violations[0].Path)
		})
	}
}
