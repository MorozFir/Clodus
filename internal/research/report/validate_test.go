package report_test

import (
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/report"
)

// EN: assertInvalid checks that the JSON is rejected with a validation error that mentions every given fragment.
// RU: assertInvalid проверяет, что JSON отклонен ошибкой проверки, упоминающей каждый заданный фрагмент.
func assertInvalid(t *testing.T, data []byte, mentions ...string) {
	t.Helper()
	_, err := report.Validate(data)
	verr := requireValidationError(t, err)
	for _, m := range mentions {
		assert.Contains(t, verr.Error(), m)
	}
}

func uncitedReport() report.Report {
	r := sampleReport()
	r.Findings = append(r.Findings, report.Finding{Claim: "An unsupported claim.", Confidence: report.ConfidenceLow, Citations: []report.Citation{}})
	return r
}

func TestValidate_AcceptsValidReport(t *testing.T) {
	want := sampleReport()

	got, err := report.Validate(reportJSON(t, want))

	require.NoError(t, err)
	assert.Equal(t, want, got)
	require.NoError(t, report.ValidateReport(want))
}

func TestValidate_UncitedFindingIsNamed(t *testing.T) {
	r := uncitedReport()
	t.Run("json", func(t *testing.T) {
		_, err := report.Validate(reportJSON(t, r))

		verr := requireValidationError(t, err)
		require.Len(t, verr.Violations, 1)
		assert.True(t, strings.HasPrefix(verr.Violations[0].Path, "findings[2]"), "path %q names the finding", verr.Violations[0].Path)
		assert.Contains(t, verr.Violations[0].Message, "An unsupported claim.")
		assert.Contains(t, verr.Error(), "findings[2]")
		assert.Contains(t, verr.Error(), "An unsupported claim.")
	})
	t.Run("struct", func(t *testing.T) {
		err := report.ValidateReport(r)

		verr := requireValidationError(t, err)
		require.Len(t, verr.Violations, 1)
		assert.True(t, strings.HasPrefix(verr.Violations[0].Path, "findings[2]"))
		assert.Contains(t, verr.Violations[0].Message, "An unsupported claim.")
	})
	t.Run("citations key absent", func(t *testing.T) {
		data := mutatedJSON(t, func(doc map[string]any) { delete(findingDoc(t, doc, 1), "citations") })

		assertInvalid(t, data, "findings[1]")
	})
}

func TestValidate_ReportsEveryViolation(t *testing.T) {
	r := sampleReport()
	r.Findings[0].Citations = []report.Citation{}
	r.Findings = append(r.Findings, report.Finding{Claim: "Second gap.", Confidence: report.ConfidenceLow, Citations: []report.Citation{}})

	_, err := report.Validate(reportJSON(t, r))

	verr := requireValidationError(t, err)
	require.Len(t, verr.Violations, 2)
	assert.True(t, strings.HasPrefix(verr.Violations[0].Path, "findings[0]"))
	assert.True(t, strings.HasPrefix(verr.Violations[1].Path, "findings[2]"))
}

func TestValidate_UnverifiedFindingWithoutCitationsIsAccepted(t *testing.T) {
	r := sampleReport()
	r.Findings[1].Citations = []report.Citation{}
	r.Findings[1].Unverified = true

	got, err := report.Validate(reportJSON(t, r))

	require.NoError(t, err)
	assert.True(t, got.Findings[1].Unverified)
	assert.Empty(t, got.Findings[1].Citations)
	require.NoError(t, report.ValidateReport(r))
}

func TestValidate_UnverifiedFindingMayKeepCitations(t *testing.T) {
	r := sampleReport()
	r.Findings[0].Unverified = true

	require.NoError(t, report.ValidateReport(r))
}

func TestValidate_RejectsMalformedInput(t *testing.T) {
	t.Run("not json", func(t *testing.T) { assertInvalid(t, []byte("this is not json")) })
	t.Run("empty input", func(t *testing.T) { assertInvalid(t, []byte("")) })
	t.Run("truncated document", func(t *testing.T) {
		data := reportJSON(t, sampleReport())
		assertInvalid(t, data[:len(data)/2])
	})
	t.Run("trailing data", func(t *testing.T) {
		assertInvalid(t, append(reportJSON(t, sampleReport()), []byte(` {"extra":true}`)...))
	})
	t.Run("array instead of object", func(t *testing.T) { assertInvalid(t, []byte(`[]`)) })
	t.Run("null", func(t *testing.T) { assertInvalid(t, []byte(`null`)) })
	t.Run("empty object", func(t *testing.T) { assertInvalid(t, []byte(`{}`), "question") })
}

func TestValidate_RejectsUnknownAndMissingFields(t *testing.T) {
	t.Run("unknown top-level field", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) { doc["bogus_field"] = 1 }), "bogus_field")
	})
	t.Run("unknown finding field", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) { findingDoc(t, doc, 0)["bogus_field"] = true }), "bogus_field")
	})
	t.Run("unknown citation field", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) { citationDoc(t, doc, 0, 0)["bogus_field"] = "x" }), "bogus_field")
	})
	t.Run("unknown cost field", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) {
			cost, _ := doc["estimated_cost"].(map[string]any)
			cost["bogus_field"] = 1
		}), "bogus_field")
	})
	t.Run("missing question", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) { delete(doc, "question") }), "question")
	})
	t.Run("empty question", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) { doc["question"] = "" }), "question")
	})
	t.Run("missing short answer", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) { delete(doc, "short_answer") }), "short_answer")
	})
	t.Run("missing findings", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) { delete(doc, "findings") }), "findings")
	})
	t.Run("missing gaps", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) { delete(doc, "gaps") }), "gaps")
	})
	t.Run("missing contradictions", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) { delete(doc, "contradictions") }), "contradictions")
	})
	t.Run("missing providers", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) { delete(doc, "providers") }), "providers")
	})
	t.Run("missing estimated cost", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) { delete(doc, "estimated_cost") }), "estimated_cost")
	})
	t.Run("negative cost", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) {
			cost, _ := doc["estimated_cost"].(map[string]any)
			cost["amount"] = -0.5
		}), "estimated_cost")
	})
	t.Run("empty currency", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) {
			cost, _ := doc["estimated_cost"].(map[string]any)
			cost["currency"] = ""
		}), "estimated_cost")
	})
	t.Run("bad creation time", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) { doc["created"] = "last Tuesday" }), "created")
	})
	t.Run("date without time", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) { doc["created"] = "2026-10-11" }), "created")
	})
	t.Run("empty claim", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) { findingDoc(t, doc, 1)["claim"] = "" }), "findings[1]")
	})
	t.Run("missing claim", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) { delete(findingDoc(t, doc, 0), "claim") }), "findings[0]")
	})
	t.Run("missing confidence", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) { delete(findingDoc(t, doc, 0), "confidence") }), "findings[0]", "confidence")
	})
}

func TestValidate_ConfidenceIsLowMediumOrHigh(t *testing.T) {
	for _, level := range []report.Confidence{report.ConfidenceLow, report.ConfidenceMedium, report.ConfidenceHigh} {
		r := sampleReport()
		r.Findings[0].Confidence = level
		_, err := report.Validate(reportJSON(t, r))
		require.NoError(t, err, "confidence %q", level)
	}
	t.Run("unknown level", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) { findingDoc(t, doc, 0)["confidence"] = "urgent" }), "findings[0]", "confidence")
	})
	t.Run("capitalized level", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) { findingDoc(t, doc, 1)["confidence"] = "High" }), "findings[1]", "confidence")
	})
	t.Run("empty level", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) { findingDoc(t, doc, 0)["confidence"] = "" }), "findings[0]", "confidence")
	})
	t.Run("struct form", func(t *testing.T) {
		r := sampleReport()
		r.Findings[0].Confidence = "urgent"

		verr := requireValidationError(t, report.ValidateReport(r))

		assert.Contains(t, verr.Error(), "findings[0]")
	})
}

func TestValidate_CitationIsExternalOrInternal(t *testing.T) {
	t.Run("external citation", func(t *testing.T) {
		r := sampleReport()
		r.Findings[0].Citations = []report.Citation{{URL: urlGoBlog, RetrievedAt: "2026-10-11T09:20:00+03:00", Quote: "q"}}

		_, err := report.Validate(reportJSON(t, r))

		require.NoError(t, err)
	})
	t.Run("internal citation", func(t *testing.T) {
		r := sampleReport()
		r.Findings[0].Citations = []report.Citation{{Location: "dir/sub file.go:120", Quote: "q"}}

		_, err := report.Validate(reportJSON(t, r))

		require.NoError(t, err)
	})
	t.Run("both url and location", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) { citationDoc(t, doc, 0, 0)["location"] = "a.go:1" }), "findings[0].citations[0]")
	})
	t.Run("neither url nor location", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) {
			c := citationDoc(t, doc, 0, 0)
			delete(c, "url")
			delete(c, "retrieved_at")
		}), "findings[0].citations[0]")
	})
	t.Run("external without retrieval time", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) { delete(citationDoc(t, doc, 0, 0), "retrieved_at") }), "findings[0].citations[0]")
	})
	t.Run("external without quote", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) { delete(citationDoc(t, doc, 0, 0), "quote") }), "findings[0].citations[0]")
	})
	t.Run("internal without quote", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) { delete(citationDoc(t, doc, 0, 1), "quote") }), "findings[0].citations[1]")
	})
	t.Run("empty quote", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) { citationDoc(t, doc, 1, 0)["quote"] = "" }), "findings[1].citations[0]")
	})
	t.Run("internal with retrieval time", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) { citationDoc(t, doc, 0, 1)["retrieved_at"] = "2026-10-11T09:20:00Z" }), "findings[0].citations[1]")
	})
	t.Run("empty url", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) { citationDoc(t, doc, 1, 0)["url"] = "" }), "findings[1].citations[0]")
	})
	t.Run("bad retrieval time", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) { citationDoc(t, doc, 0, 0)["retrieved_at"] = "yesterday" }), "findings[0].citations[0]")
	})
	t.Run("retrieval date without time", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) { citationDoc(t, doc, 0, 0)["retrieved_at"] = "2026-10-11" }), "findings[0].citations[0]")
	})
}

func TestValidate_InternalLocationIsPathAndLine(t *testing.T) {
	t.Run("no line", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) { citationDoc(t, doc, 0, 1)["location"] = "main.go" }), "findings[0].citations[1]")
	})
	t.Run("zero line", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) { citationDoc(t, doc, 0, 1)["location"] = "main.go:0" }), "findings[0].citations[1]")
	})
	t.Run("negative line", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) { citationDoc(t, doc, 0, 1)["location"] = "main.go:-1" }), "findings[0].citations[1]")
	})
	t.Run("non numeric line", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) { citationDoc(t, doc, 0, 1)["location"] = "main.go:abc" }), "findings[0].citations[1]")
	})
	t.Run("fractional line", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) { citationDoc(t, doc, 0, 1)["location"] = "main.go:1.5" }), "findings[0].citations[1]")
	})
	t.Run("empty path", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) { citationDoc(t, doc, 0, 1)["location"] = ":5" }), "findings[0].citations[1]")
	})
	t.Run("empty location", func(t *testing.T) {
		assertInvalid(t, mutatedJSON(t, func(doc map[string]any) { citationDoc(t, doc, 0, 1)["location"] = "" }), "findings[0].citations[1]")
	})
	t.Run("struct form", func(t *testing.T) {
		r := sampleReport()
		r.Findings[0].Citations[1].Location = "main.go:0"

		verr := requireValidationError(t, report.ValidateReport(r))

		assert.Contains(t, verr.Error(), "findings[0].citations[1]")
	})
}
