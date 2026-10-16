package schema_test

import (
	"encoding/json"
	"sort"
	"strings"
	"testing"

	"github.com/google/jsonschema-go/jsonschema"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/schema"
)

type doc = map[string]any

// EN: decodeSchema returns the embedded schema as a generic document.
// RU: decodeSchema возвращает встроенную схему как общий документ.
func decodeSchema(t *testing.T) doc {
	t.Helper()
	var d doc
	require.NoError(t, json.Unmarshal(schema.ReportSchema, &d))
	return d
}

func asDoc(t *testing.T, v any) doc {
	t.Helper()
	d, ok := v.(doc)
	require.True(t, ok, "expected an object, got %T", v)
	return d
}

// EN: deref follows a local $ref of the form #/$defs/<name>.
// RU: deref следует локальной ссылке $ref вида #/$defs/<name>.
func deref(t *testing.T, root, node doc) doc {
	t.Helper()
	ref, ok := node["$ref"].(string)
	if !ok {
		return node
	}
	const prefix = "#/$defs/"
	require.Contains(t, ref, prefix)
	defs := asDoc(t, root["$defs"])
	target, found := defs[ref[len(prefix):]]
	require.True(t, found, "definition %s exists", ref)
	return asDoc(t, target)
}

func stringsOf(t *testing.T, v any) []string {
	t.Helper()
	list, ok := v.([]any)
	require.True(t, ok, "expected a list, got %T", v)
	out := make([]string, 0, len(list))
	for _, item := range list {
		s, ok := item.(string)
		require.True(t, ok)
		out = append(out, s)
	}
	return out
}

func validReport() doc {
	return doc{
		"question":     "How does context cancellation propagate?",
		"short_answer": "Parent cancellation cancels children.",
		"created":      "2026-10-11T09:30:00Z",
		"findings": []any{
			doc{
				"claim":      "Parent cancellation cancels children.",
				"confidence": "high",
				"citations": []any{
					doc{"url": "https://go.dev/blog/context", "retrieved_at": "2026-10-11T09:20:00Z", "quote": "cancels all Contexts"},
					doc{"location": "internal/ctx/ctx.go:12", "quote": "func WithCancel"},
				},
			},
		},
		"gaps":           []any{"custom implementations"},
		"contradictions": []any{},
		"providers":      []any{"searxng"},
		"estimated_cost": doc{"amount": 0.004, "currency": "USD"},
	}
}

func resolveSchema(t *testing.T) *jsonschema.Resolved {
	t.Helper()
	var s jsonschema.Schema
	require.NoError(t, json.Unmarshal(schema.ReportSchema, &s))
	resolved, err := s.Resolve(nil)
	require.NoError(t, err, "the embedded schema compiles")
	return resolved
}

// EN: instance converts a document to the form the validator takes.
// RU: instance приводит документ к форме, которую принимает валидатор.
func instance(t *testing.T, d doc) any {
	t.Helper()
	encoded, err := json.Marshal(d)
	require.NoError(t, err)
	var out any
	require.NoError(t, json.Unmarshal(encoded, &out))
	return out
}

func TestReportSchema_IsJSONSchema2020(t *testing.T) {
	d := decodeSchema(t)

	assert.Equal(t, "https://json-schema.org/draft/2020-12/schema", d["$schema"])
	assert.Equal(t, "object", d["type"])
	assert.Equal(t, false, d["additionalProperties"], "unknown report fields are rejected")
}

func TestReportSchema_DefinesTheReportFields(t *testing.T) {
	root := decodeSchema(t)

	props := asDoc(t, root["properties"])
	for _, field := range []string{"question", "short_answer", "created", "findings", "gaps", "contradictions", "providers", "estimated_cost"} {
		assert.Contains(t, props, field)
	}
	assert.ElementsMatch(t,
		[]string{"question", "short_answer", "created", "findings", "gaps", "contradictions", "providers", "estimated_cost"},
		stringsOf(t, root["required"]))

	findings := asDoc(t, props["findings"])
	assert.Equal(t, "array", findings["type"])
	finding := deref(t, root, asDoc(t, findings["items"]))
	findingProps := asDoc(t, finding["properties"])
	for _, field := range []string{"claim", "citations", "confidence"} {
		assert.Contains(t, findingProps, field)
	}
	assert.Subset(t, stringsOf(t, finding["required"]), []string{"claim", "citations", "confidence"})
	assert.Equal(t, false, finding["additionalProperties"])
	confidence := asDoc(t, findingProps["confidence"])
	assert.ElementsMatch(t, []string{"low", "medium", "high"}, stringsOf(t, confidence["enum"]))

	cost := deref(t, root, asDoc(t, props["estimated_cost"]))
	assert.Contains(t, asDoc(t, cost["properties"]), "amount")
	assert.Contains(t, asDoc(t, cost["properties"]), "currency")
}

func TestReportSchema_CitationIsExternalOrInternal(t *testing.T) {
	root := decodeSchema(t)
	props := asDoc(t, root["properties"])
	finding := deref(t, root, asDoc(t, asDoc(t, props["findings"])["items"]))
	citations := asDoc(t, asDoc(t, finding["properties"])["citations"])
	citation := deref(t, root, asDoc(t, citations["items"]))

	branches, ok := citation["oneOf"].([]any)
	require.True(t, ok, "a citation is one of two forms")
	require.Len(t, branches, 2)
	var required []string
	for _, branch := range branches {
		form := deref(t, root, asDoc(t, branch))
		assert.Equal(t, false, form["additionalProperties"])
		fields := stringsOf(t, form["required"])
		sort.Strings(fields)
		required = append(required, strings.Join(fields, ","))
	}
	assert.ElementsMatch(t, []string{"quote,retrieved_at,url", "location,quote"}, required)
}

func TestReportSchema_AcceptsAndRejectsDocuments(t *testing.T) {
	resolved := resolveSchema(t)
	t.Run("valid report", func(t *testing.T) {
		require.NoError(t, resolved.Validate(instance(t, validReport())))
	})
	t.Run("unverified finding without citations", func(t *testing.T) {
		d := validReport()
		finding := asDoc(t, d["findings"].([]any)[0])
		finding["citations"] = []any{}
		finding["unverified"] = true

		require.NoError(t, resolved.Validate(instance(t, d)))
	})
	t.Run("missing question", func(t *testing.T) {
		d := validReport()
		delete(d, "question")

		require.Error(t, resolved.Validate(instance(t, d)))
	})
	t.Run("unknown field", func(t *testing.T) {
		d := validReport()
		d["bogus"] = true

		require.Error(t, resolved.Validate(instance(t, d)))
	})
	t.Run("unknown confidence", func(t *testing.T) {
		d := validReport()
		asDoc(t, d["findings"].([]any)[0])["confidence"] = "certain"

		require.Error(t, resolved.Validate(instance(t, d)))
	})
	t.Run("citation of both forms", func(t *testing.T) {
		d := validReport()
		citation := asDoc(t, asDoc(t, d["findings"].([]any)[0])["citations"].([]any)[0])
		citation["location"] = "a.go:1"

		require.Error(t, resolved.Validate(instance(t, d)))
	})
	t.Run("citation of neither form", func(t *testing.T) {
		d := validReport()
		asDoc(t, d["findings"].([]any)[0])["citations"] = []any{doc{"quote": "only a quote"}}

		require.Error(t, resolved.Validate(instance(t, d)))
	})
	t.Run("external citation without retrieval time", func(t *testing.T) {
		d := validReport()
		delete(asDoc(t, asDoc(t, d["findings"].([]any)[0])["citations"].([]any)[0]), "retrieved_at")

		require.Error(t, resolved.Validate(instance(t, d)))
	})
	t.Run("internal location without line", func(t *testing.T) {
		d := validReport()
		asDoc(t, asDoc(t, d["findings"].([]any)[0])["citations"].([]any)[1])["location"] = "ctx.go"

		require.Error(t, resolved.Validate(instance(t, d)))
	})
	t.Run("internal location with zero line", func(t *testing.T) {
		d := validReport()
		asDoc(t, asDoc(t, d["findings"].([]any)[0])["citations"].([]any)[1])["location"] = "ctx.go:0"

		require.Error(t, resolved.Validate(instance(t, d)))
	})
	t.Run("finding without citations key", func(t *testing.T) {
		d := validReport()
		delete(asDoc(t, d["findings"].([]any)[0]), "citations")

		require.Error(t, resolved.Validate(instance(t, d)))
	})
}
