package report_test

import (
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/report"
)

// EN: hostileReport carries text that a naive Markdown layout would lose: headings, fences, front matter markers,
// EN: list markers, tables, HTML, edge whitespace, carriage returns and non-Latin text.
// RU: hostileReport содержит текст, который наивная Markdown-раскладка потеряла бы: заголовки, ограждения, маркеры
// RU: frontmatter, маркеры списков, таблицы, HTML, пробелы по краям, возвраты каретки и нелатинский текст.
func hostileReport() report.Report {
	return report.Report{
		Question:    "# Is `---` a \"delimiter\"?\n\nSecond line with trailing space ",
		ShortAnswer: "  Leading spaces, tabs\tand | pipes |\r\nand a CRLF; <b>html</b> & entities &amp; \\ backslash",
		Created:     "2026-10-11T09:30:00+03:00",
		Findings: []report.Finding{
			{
				Claim:      "```go\nfmt.Println(\"fence\")\n```\n---\n## Not a heading\n- not a list\n1. not a number",
				Confidence: report.ConfidenceLow,
				Citations: []report.Citation{
					{URL: "https://example.test/a?b=c&d=%20e#frag", RetrievedAt: "2026-10-11T06:30:00Z", Quote: "> quoted\n> block\n\n* * *\n"},
					{Location: "dir with space/файл.go:42", Quote: "Привет, мир! 日本語 🚀"},
				},
			},
			{
				Claim:      "Unverified claim kept after repair.",
				Confidence: report.ConfidenceMedium,
				Unverified: true,
				Citations:  []report.Citation{},
			},
		},
		Gaps:           []string{"[link](http://x) and ![image](y)", "   "},
		Contradictions: []string{"A | B", "---"},
		Providers:      []string{"one", "two words", "# three"},
		EstimatedCost:  report.Cost{Amount: 1234567.891, Currency: "USD"},
	}
}

func emptyListsReport() report.Report {
	r := sampleReport()
	r.Findings = []report.Finding{}
	r.Gaps = []string{}
	r.Contradictions = []string{}
	r.Providers = []string{}
	r.EstimatedCost = report.Cost{Amount: 0, Currency: "USD"}
	return r
}

func TestRender_IsDeterministic(t *testing.T) {
	first, err := report.Render(sampleReport())
	require.NoError(t, err)

	second, err := report.Render(sampleReport())

	require.NoError(t, err)
	assert.Equal(t, first, second, "equal reports render to identical bytes")
	assert.NotEmpty(t, first)
	third, err := report.Render(sampleReport())
	require.NoError(t, err)
	assert.Equal(t, first, third)
}

func TestRender_ShowsTheReportContentInOrder(t *testing.T) {
	r := sampleReport()

	out, err := report.Render(r)

	require.NoError(t, err)
	last := -1
	for _, fragment := range []string{
		r.Question,
		r.ShortAnswer,
		r.Findings[0].Claim,
		urlGoBlog,
		quoteGoBlog,
		"internal/ctx/ctx.go:12",
		r.Findings[1].Claim,
		r.Gaps[0],
		r.Contradictions[0],
		"searxng",
		"USD",
	} {
		idx := strings.Index(out, fragment)
		require.GreaterOrEqual(t, idx, 0, "%q is rendered", fragment)
		assert.Greater(t, idx, last, "%q follows the previous section", fragment)
		last = idx
	}
	for _, level := range []string{"high", "medium"} {
		assert.Contains(t, out, level)
	}
}

func TestRender_DiffersWhenTheReportDiffers(t *testing.T) {
	base, err := report.Render(sampleReport())
	require.NoError(t, err)
	changed := sampleReport()
	changed.Findings[1].Confidence = report.ConfidenceLow

	other, err := report.Render(changed)

	require.NoError(t, err)
	assert.NotEqual(t, base, other)
}

func TestRender_RefusesInvalidReport(t *testing.T) {
	out, err := report.Render(uncitedReport())

	verr := requireValidationError(t, err)
	assert.Contains(t, verr.Error(), "findings[2]")
	assert.Empty(t, out)
}

func TestParse_RoundTripYieldsTheSameJSON(t *testing.T) {
	check := func(t *testing.T, r report.Report) {
		t.Helper()
		require.NoError(t, report.ValidateReport(r), "the fixture is a valid report")
		rendered, err := report.Render(r)
		require.NoError(t, err)

		parsed, err := report.Parse(rendered)

		require.NoError(t, err)
		assertSameJSON(t, r, parsed)
	}
	t.Run("sample report", func(t *testing.T) { check(t, sampleReport()) })
	t.Run("empty lists", func(t *testing.T) { check(t, emptyListsReport()) })
	t.Run("hostile text", func(t *testing.T) { check(t, hostileReport()) })
	t.Run("unverified finding without citations", func(t *testing.T) {
		r := sampleReport()
		r.Findings[0].Citations = []report.Citation{}
		r.Findings[0].Unverified = true
		check(t, r)
	})
	t.Run("many findings", func(t *testing.T) {
		r := sampleReport()
		for range 12 {
			r.Findings = append(r.Findings, r.Findings[0])
		}
		check(t, r)
	})
	t.Run("fractional cost", func(t *testing.T) {
		r := sampleReport()
		r.EstimatedCost = report.Cost{Amount: 0.1 + 0.2, Currency: "EUR"}
		check(t, r)
	})
}

func TestParse_AcceptsLeadingFrontmatter(t *testing.T) {
	r := sampleReport()
	rendered, err := report.Render(r)
	require.NoError(t, err)

	parsed, err := report.Parse("---\nquestion: x\ncreated: 2026-10-11T09:30:00Z\n---\n\n" + rendered)

	require.NoError(t, err)
	assertSameJSON(t, r, parsed)
}

func TestParse_RejectsDocumentsThatAreNotReports(t *testing.T) {
	t.Run("empty document", func(t *testing.T) {
		_, err := report.Parse("")
		requireFailure(t, err)
	})
	t.Run("plain prose", func(t *testing.T) {
		_, err := report.Parse("Just a paragraph of prose.\n\nAnother one.\n")
		requireFailure(t, err)
	})
	t.Run("frontmatter only", func(t *testing.T) {
		_, err := report.Parse("---\nquestion: x\n---\n")
		requireFailure(t, err)
	})
}
