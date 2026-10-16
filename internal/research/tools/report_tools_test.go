package tools_test

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	sdk "github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/fetch"
	"github.com/MorozFir/clodus/internal/research/report"
	"github.com/MorozFir/clodus/internal/research/testutil"
	"github.com/MorozFir/clodus/internal/research/tools"
)

const (
	reportURL       = "https://docs.example.test/context"
	reportQuote     = "cancels all derived contexts"
	reportPageText  = "Package context: cancelling a parent  cancels ALL derived contexts at once.\nNothing else matters."
	reportFileName  = "notes/a.txt"
	reportFileLines = "line one\nline two has the marker\nline three\n"
	defaultSession  = "s-default"
)

type doc = map[string]any

// EN: reportDoc returns a valid report: finding 0 cites a page, finding 1 cites a file in the working directory.
// RU: reportDoc возвращает допустимый отчет: находка 0 цитирует страницу, находка 1 цитирует файл в рабочем каталоге.
func reportDoc() doc {
	return doc{
		"question":     "How does context cancellation propagate?",
		"short_answer": "A parent cancels its children.",
		"created":      "2026-10-11T09:30:00Z",
		"findings": []any{
			doc{
				"claim":      "Cancelling a parent cancels its children.",
				"confidence": "high",
				"citations": []any{
					doc{"url": reportURL, "retrieved_at": "2026-10-11T09:20:00Z", "quote": reportQuote},
				},
			},
			doc{
				"claim":      "The notes file records the marker.",
				"confidence": "medium",
				"citations": []any{
					doc{"location": reportFileName + ":2", "quote": "has the marker"},
				},
			},
		},
		"gaps":           []any{"custom implementations"},
		"contradictions": []any{},
		"providers":      []any{"searxng"},
		"estimated_cost": doc{"amount": 0.004, "currency": "USD"},
	}
}

// EN: uncitedDoc is reportDoc whose finding 1 has no citations.
// RU: uncitedDoc - reportDoc, у находки 1 которого нет цитат.
func uncitedDoc() doc {
	d := reportDoc()
	finding, _ := d["findings"].([]any)[1].(doc)
	finding["citations"] = []any{}
	return d
}

// EN: reportEnv is a harness with a default session, a recorded page and a working directory with the cited file.
// RU: reportEnv - harness с сессией по умолчанию, записанной страницей и рабочим каталогом с цитируемым файлом.
type reportEnv struct {
	h       *harness
	session *sdk.ClientSession
	work    string
}

func newReportEnv(t *testing.T) *reportEnv {
	t.Helper()
	h := newHarness(t, harnessOptions{serviceOpts: []tools.Option{tools.WithSessionID(defaultSession)}})
	session := h.connect(t)
	base := t.TempDir()
	work := filepath.Join(base, "work")
	require.NoError(t, os.MkdirAll(filepath.Join(work, "notes"), 0o750))
	require.NoError(t, os.WriteFile(filepath.Join(work, filepath.FromSlash(reportFileName)), []byte(reportFileLines), 0o600))
	t.Chdir(work)
	recordPage(t, h, defaultSession, reportURL, reportPageText)
	return &reportEnv{h: h, session: session, work: work}
}

func recordPage(t *testing.T, h *harness, session, url, text string) {
	t.Helper()
	require.NoError(t, h.log.Record(bgCtx(t), fetch.Entry{
		SessionID: session, URL: url, FinalURL: url, ContentHash: "hash", Status: fetch.StatusOK, FetchedAt: testutil.FixedNow, Text: text,
	}))
}

func (e *reportEnv) validate(t *testing.T, args doc) *sdk.CallToolResult {
	t.Helper()
	return callTool(t, e.session, "research_validate_report", args)
}

func (e *reportEnv) save(t *testing.T, args doc) *sdk.CallToolResult {
	t.Helper()
	return callTool(t, e.session, "research_save_report", args)
}

func jsonOf(t *testing.T, v any) string {
	t.Helper()
	encoded, err := json.Marshal(v)
	require.NoError(t, err)
	return string(encoded)
}

// EN: asList reads a field of a structured result as a list.
// RU: asList читает поле структурированного результата как список.
func asList(t *testing.T, out map[string]any, key string) []any {
	t.Helper()
	list, ok := out[key].([]any)
	require.True(t, ok, "%s is a list in %v", key, out)
	return list
}

// EN: violationFor finds the violation whose path starts with prefix.
// RU: violationFor находит нарушение, путь которого начинается с prefix.
func violationFor(t *testing.T, out map[string]any, prefix string) map[string]any {
	t.Helper()
	for _, item := range asList(t, out, "violations") {
		v, ok := item.(map[string]any)
		require.True(t, ok)
		if path, _ := v["path"].(string); strings.HasPrefix(path, prefix) {
			return v
		}
	}
	require.FailNow(t, "no violation for "+prefix, jsonOf(t, out))
	return nil
}

func TestReportTools_ListedWithStrictSchemas(t *testing.T) {
	h := newHarness(t, harnessOptions{})
	session := h.connect(t)
	listed, err := session.ListTools(bgCtx(t), nil)
	require.NoError(t, err)
	byName := map[string]*sdk.Tool{}
	for _, tool := range listed.Tools {
		byName[tool.Name] = tool
	}

	t.Run("research_validate_report", func(t *testing.T) {
		tool, ok := byName["research_validate_report"]
		require.True(t, ok, "the tool is listed")
		assert.NotEmpty(t, tool.Description)
		in := schemaOf(t, tool.InputSchema)
		assert.Equal(t, "object", in["type"])
		assert.Equal(t, false, in["additionalProperties"], "unknown arguments are rejected")
		assert.Equal(t, []string{"report"}, stringsOf(in["required"]))
		props := propertiesOf(t, in)
		for _, field := range []string{"report", "verify", "fix", "session_id"} {
			assert.Contains(t, props, field)
		}
		assert.Equal(t, "boolean", schemaOf(t, props["verify"])["type"])
		assert.Equal(t, "boolean", schemaOf(t, props["fix"])["type"])
		out := schemaOf(t, tool.OutputSchema)
		assert.Equal(t, "object", out["type"])
		for _, field := range []string{"valid", "violations", "failures", "report"} {
			assert.Contains(t, propertiesOf(t, out), field)
		}
		assert.Subset(t, stringsOf(out["required"]), []string{"valid", "violations", "failures"})
		failureProps := propertiesOf(t, schemaOf(t, schemaOf(t, propertiesOf(t, out)["failures"])["items"]))
		for _, field := range []string{"finding", "citation", "reason"} {
			assert.Contains(t, failureProps, field)
		}
		violationProps := propertiesOf(t, schemaOf(t, schemaOf(t, propertiesOf(t, out)["violations"])["items"]))
		assert.Contains(t, violationProps, "path")
		assert.Contains(t, violationProps, "message")
	})
	t.Run("research_save_report", func(t *testing.T) {
		tool, ok := byName["research_save_report"]
		require.True(t, ok, "the tool is listed")
		assert.NotEmpty(t, tool.Description)
		in := schemaOf(t, tool.InputSchema)
		assert.Equal(t, "object", in["type"])
		assert.Equal(t, false, in["additionalProperties"])
		assert.Equal(t, []string{"report"}, stringsOf(in["required"]))
		props := propertiesOf(t, in)
		for _, field := range []string{"report", "slug", "overwrite"} {
			assert.Contains(t, props, field)
		}
		out := schemaOf(t, tool.OutputSchema)
		assert.Equal(t, []string{"path", "slug"}, stringsOf(out["required"]))
	})
}

func TestReportTools_OnlySaveIsAWriteTool(t *testing.T) {
	h := newHarness(t, harnessOptions{})

	assert.False(t, h.tool(t, "research_validate_report").Write, "validation changes nothing")
	assert.True(t, h.tool(t, "research_save_report").Write, "saving writes a file")
	for _, name := range []string{"research_web_search", "research_docs_search", "research_code_search", "research_paper_search", "research_fetch"} {
		assert.False(t, h.tool(t, name).Write, name)
	}
}

func TestReportTools_ValidateAcceptsValidReport(t *testing.T) {
	e := newReportEnv(t)

	res := e.validate(t, doc{"report": reportDoc()})

	out := structured(t, res)
	assert.Equal(t, true, out["valid"])
	assert.Empty(t, asList(t, out, "violations"))
	assert.Empty(t, asList(t, out, "failures"))
	assert.JSONEq(t, jsonOf(t, reportDoc()), jsonOf(t, out["report"]), "the checked report is returned")
}

func TestReportTools_ValidateNamesUncitedFinding(t *testing.T) {
	e := newReportEnv(t)

	res := e.validate(t, doc{"report": uncitedDoc()})

	out := structured(t, res)
	assert.Equal(t, false, out["valid"], "an invalid report is a normal result, not a protocol error")
	v := violationFor(t, out, "findings[1]")
	assert.Contains(t, v["message"], "The notes file records the marker.")
	assert.NotContains(t, out, "report", "no report is returned when it failed validation")
}

func TestReportTools_ValidateReportsSchemaViolationsAsResult(t *testing.T) {
	e := newReportEnv(t)
	t.Run("unknown field", func(t *testing.T) {
		d := reportDoc()
		d["bogus_field"] = 1

		out := structured(t, e.validate(t, doc{"report": d}))

		assert.Equal(t, false, out["valid"])
		assert.Contains(t, jsonOf(t, out["violations"]), "bogus_field")
	})
	t.Run("unknown confidence", func(t *testing.T) {
		d := reportDoc()
		finding, _ := d["findings"].([]any)[0].(doc)
		finding["confidence"] = "certain"

		out := structured(t, e.validate(t, doc{"report": d}))

		assert.Equal(t, false, out["valid"])
		violationFor(t, out, "findings[0]")
	})
	t.Run("malformed timestamp", func(t *testing.T) {
		d := reportDoc()
		d["created"] = "tomorrow"

		out := structured(t, e.validate(t, doc{"report": d}))

		assert.Equal(t, false, out["valid"])
		assert.Contains(t, jsonOf(t, out["violations"]), "created")
	})
	t.Run("empty object", func(t *testing.T) {
		out := structured(t, e.validate(t, doc{"report": doc{}}))

		assert.Equal(t, false, out["valid"])
		assert.NotEmpty(t, asList(t, out, "violations"))
	})
}

func TestReportTools_ValidateRejectsMalformedArguments(t *testing.T) {
	e := newReportEnv(t)
	t.Run("report is not an object", func(t *testing.T) {
		res := e.validate(t, doc{"report": "text"})
		require.True(t, res.IsError)
		assert.Contains(t, resultText(t, res), "invalid arguments")
	})
	t.Run("report is missing", func(t *testing.T) {
		res := e.validate(t, doc{"verify": true})
		require.True(t, res.IsError)
		assert.Contains(t, resultText(t, res), "invalid arguments")
	})
	t.Run("unknown argument", func(t *testing.T) {
		res := e.validate(t, doc{"report": reportDoc(), "strict": true})
		require.True(t, res.IsError)
		assert.Contains(t, resultText(t, res), "invalid arguments")
	})
	t.Run("empty session", func(t *testing.T) {
		res := e.validate(t, doc{"report": reportDoc(), "verify": true, "session_id": ""})
		require.True(t, res.IsError)
		assert.Contains(t, resultText(t, res), "invalid arguments")
	})
}

func TestReportTools_VerifyChecksCitationsAgainstTheFetchLog(t *testing.T) {
	t.Run("citations hold", func(t *testing.T) {
		e := newReportEnv(t)

		out := structured(t, e.validate(t, doc{"report": reportDoc(), "verify": true}))

		assert.Equal(t, true, out["valid"])
		assert.Empty(t, asList(t, out, "failures"))
	})
	t.Run("url missing from the fetch log", func(t *testing.T) {
		e := newReportEnv(t)
		d := reportDoc()
		citation, _ := d["findings"].([]any)[0].(doc)["citations"].([]any)[0].(doc)
		citation["url"] = "https://never-fetched.example.test/page"

		out := structured(t, e.validate(t, doc{"report": d, "verify": true}))

		assert.Equal(t, false, out["valid"])
		assert.Equal(t, []any{doc{"finding": float64(0), "citation": float64(0), "reason": "not-fetched"}}, asList(t, out, "failures"))
		assert.Empty(t, asList(t, out, "violations"), "the report itself is valid")
		assert.JSONEq(t, jsonOf(t, d), jsonOf(t, out["report"]), "without fix the report is returned unchanged")
	})
	t.Run("quote missing from the page", func(t *testing.T) {
		e := newReportEnv(t)
		d := reportDoc()
		citation, _ := d["findings"].([]any)[0].(doc)["citations"].([]any)[0].(doc)
		citation["quote"] = "a sentence the page never contained"

		out := structured(t, e.validate(t, doc{"report": d, "verify": true}))

		assert.Equal(t, false, out["valid"])
		assert.Equal(t, []any{doc{"finding": float64(0), "citation": float64(0), "reason": "quote-not-found"}}, asList(t, out, "failures"))
	})
	t.Run("explicit session", func(t *testing.T) {
		e := newReportEnv(t)
		recordPage(t, e.h, "s-other", "https://other.example.test/p", "the other session knows this sentence")
		d := reportDoc()
		citation, _ := d["findings"].([]any)[0].(doc)["citations"].([]any)[0].(doc)
		citation["url"] = "https://other.example.test/p"
		citation["quote"] = "knows this sentence"

		inOther := structured(t, e.validate(t, doc{"report": d, "verify": true, "session_id": "s-other"}))
		inDefault := structured(t, e.validate(t, doc{"report": d, "verify": true}))

		assert.Equal(t, true, inOther["valid"])
		assert.Equal(t, false, inDefault["valid"], "the default session did not fetch that page")
		assert.Equal(t, "not-fetched", asList(t, inDefault, "failures")[0].(map[string]any)["reason"])
	})
	t.Run("verification not requested", func(t *testing.T) {
		e := newReportEnv(t)
		d := reportDoc()
		citation, _ := d["findings"].([]any)[0].(doc)["citations"].([]any)[0].(doc)
		citation["url"] = "https://never-fetched.example.test/page"

		out := structured(t, e.validate(t, doc{"report": d}))

		assert.Equal(t, true, out["valid"], "citations are checked only on request")
		assert.Empty(t, asList(t, out, "failures"))
	})
}

func TestReportTools_VerifyChecksInternalCitationsInTheWorkingDirectory(t *testing.T) {
	t.Run("quote within three lines", func(t *testing.T) {
		e := newReportEnv(t)
		d := reportDoc()
		citation, _ := d["findings"].([]any)[1].(doc)["citations"].([]any)[0].(doc)
		citation["location"] = reportFileName + ":4"

		out := structured(t, e.validate(t, doc{"report": d, "verify": true}))

		assert.Equal(t, true, out["valid"], "line two is within three lines of line four")
	})
	t.Run("quote not in the file", func(t *testing.T) {
		e := newReportEnv(t)
		d := reportDoc()
		citation, _ := d["findings"].([]any)[1].(doc)["citations"].([]any)[0].(doc)
		citation["quote"] = "text that is not in the file"

		out := structured(t, e.validate(t, doc{"report": d, "verify": true}))

		assert.Equal(t, []any{doc{"finding": float64(1), "citation": float64(0), "reason": "quote-not-found"}}, asList(t, out, "failures"))
	})
	t.Run("file missing", func(t *testing.T) {
		e := newReportEnv(t)
		d := reportDoc()
		citation, _ := d["findings"].([]any)[1].(doc)["citations"].([]any)[0].(doc)
		citation["location"] = "notes/missing.txt:1"

		out := structured(t, e.validate(t, doc{"report": d, "verify": true}))

		assert.Equal(t, []any{doc{"finding": float64(1), "citation": float64(0), "reason": "file-not-found"}}, asList(t, out, "failures"))
	})
	t.Run("path outside the working directory", func(t *testing.T) {
		e := newReportEnv(t)
		require.NoError(t, os.WriteFile(filepath.Join(filepath.Dir(e.work), "outside.txt"), []byte("has the marker\n"), 0o600))
		d := reportDoc()
		citation, _ := d["findings"].([]any)[1].(doc)["citations"].([]any)[0].(doc)
		citation["location"] = "../outside.txt:1"

		out := structured(t, e.validate(t, doc{"report": d, "verify": true}))

		assert.Equal(t, []any{doc{"finding": float64(1), "citation": float64(0), "reason": "invalid-location"}}, asList(t, out, "failures"))
	})
}

func TestReportTools_FixRemovesFailedCitations(t *testing.T) {
	failingDoc := func() doc {
		d := reportDoc()
		citation, _ := d["findings"].([]any)[0].(doc)["citations"].([]any)[0].(doc)
		citation["url"] = "https://never-fetched.example.test/page"
		return d
	}
	assertFixed := func(t *testing.T, out map[string]any) {
		t.Helper()
		assert.Equal(t, true, out["valid"], "the fixed report is valid")
		assert.Equal(t, []any{doc{"finding": float64(0), "citation": float64(0), "reason": "not-fetched"}}, asList(t, out, "failures"),
			"the removed citation is listed")
		fixed, ok := out["report"].(map[string]any)
		require.True(t, ok)
		findings := asList(t, fixed, "findings")
		first, _ := findings[0].(map[string]any)
		assert.Empty(t, first["citations"])
		assert.Equal(t, true, first["unverified"], "a finding left without citations is marked unverified")
		second, _ := findings[1].(map[string]any)
		assert.NotContains(t, second, "unverified")
		assert.Len(t, second["citations"], 1)
	}
	t.Run("verify and fix", func(t *testing.T) {
		e := newReportEnv(t)

		assertFixed(t, structured(t, e.validate(t, doc{"report": failingDoc(), "verify": true, "fix": true})))
	})
	t.Run("fix alone verifies", func(t *testing.T) {
		e := newReportEnv(t)

		assertFixed(t, structured(t, e.validate(t, doc{"report": failingDoc(), "fix": true})))
	})
	t.Run("fixed report passes validation again", func(t *testing.T) {
		e := newReportEnv(t)
		first := structured(t, e.validate(t, doc{"report": failingDoc(), "verify": true, "fix": true}))

		second := structured(t, e.validate(t, doc{"report": first["report"], "verify": true}))

		assert.Equal(t, true, second["valid"])
		assert.Empty(t, asList(t, second, "failures"))
	})
}

func TestReportTools_SaveWritesTheReportUnderMemoryBank(t *testing.T) {
	e := newReportEnv(t)
	t.Run("explicit slug", func(t *testing.T) {
		out := structured(t, e.save(t, doc{"report": reportDoc(), "slug": "context-report"}))

		assert.Equal(t, "memory-bank/research/context-report.md", out["path"])
		assert.Equal(t, "context-report", out["slug"])
		loaded, err := report.Load(filepath.Join(e.work, "memory-bank", "research", "context-report.md"))
		require.NoError(t, err)
		require.NoError(t, report.ValidateReport(loaded))
		assert.Equal(t, "How does context cancellation propagate?", loaded.Question)
	})
	t.Run("existing slug gets a suffix", func(t *testing.T) {
		out := structured(t, e.save(t, doc{"report": reportDoc(), "slug": "context-report"}))

		assert.Equal(t, "memory-bank/research/context-report-2.md", out["path"])
		assert.Equal(t, "context-report-2", out["slug"], "the slug is the one of the file that was written")
		assert.FileExists(t, filepath.Join(e.work, "memory-bank", "research", "context-report-2.md"))
	})
	t.Run("overwrite replaces the file", func(t *testing.T) {
		d := reportDoc()
		d["short_answer"] = "The replacement answer."

		out := structured(t, e.save(t, doc{"report": d, "slug": "context-report", "overwrite": true}))

		assert.Equal(t, "memory-bank/research/context-report.md", out["path"])
		loaded, err := report.Load(filepath.Join(e.work, "memory-bank", "research", "context-report.md"))
		require.NoError(t, err)
		assert.Equal(t, "The replacement answer.", loaded.ShortAnswer)
	})
	t.Run("slug derived from the question", func(t *testing.T) {
		out := structured(t, e.save(t, doc{"report": reportDoc()}))

		assert.Equal(t, "memory-bank/research/how-does-context-cancellation-propagate.md", out["path"])
		assert.Equal(t, "how-does-context-cancellation-propagate", out["slug"])
	})
}

func TestReportTools_SaveRefusesInvalidReport(t *testing.T) {
	e := newReportEnv(t)

	res := e.save(t, doc{"report": uncitedDoc()})

	require.True(t, res.IsError, "an invalid report is not saved")
	text := resultText(t, res)
	assert.Contains(t, text, "findings[1]")
	assert.Contains(t, text, "The notes file records the marker.")
	assert.NoDirExists(t, filepath.Join(e.work, "memory-bank"))
}

func TestReportTools_SaveRejectsMalformedArguments(t *testing.T) {
	e := newReportEnv(t)
	t.Run("slug with path separator", func(t *testing.T) {
		res := e.save(t, doc{"report": reportDoc(), "slug": "../evil"})
		require.True(t, res.IsError)
		assert.Contains(t, resultText(t, res), "invalid arguments")
	})
	t.Run("slug with uppercase letters", func(t *testing.T) {
		res := e.save(t, doc{"report": reportDoc(), "slug": "Report"})
		require.True(t, res.IsError)
		assert.Contains(t, resultText(t, res), "invalid arguments")
	})
	t.Run("report is not an object", func(t *testing.T) {
		res := e.save(t, doc{"report": []any{}})
		require.True(t, res.IsError)
		assert.Contains(t, resultText(t, res), "invalid arguments")
	})
	t.Run("unknown argument", func(t *testing.T) {
		res := e.save(t, doc{"report": reportDoc(), "dir": "/tmp"})
		require.True(t, res.IsError)
		assert.Contains(t, resultText(t, res), "invalid arguments")
	})
	assert.NoDirExists(t, filepath.Join(e.work, "memory-bank"), "nothing is written for rejected arguments")
}

func TestReportTools_SaveReportsUnwritableMemoryBank(t *testing.T) {
	e := newReportEnv(t)
	require.NoError(t, os.WriteFile(filepath.Join(e.work, "memory-bank"), []byte("a file in the way"), 0o600))

	res := e.save(t, doc{"report": reportDoc(), "slug": "blocked"})

	require.True(t, res.IsError)
	assert.NotContains(t, resultText(t, res), e.work, "the failure does not reveal local paths")
	records := testutil.ReadAudit(t, e.h.auditDir)
	require.Len(t, records, 1)
	assert.Equal(t, "research_save_report", records[0].Tool)
	assert.Equal(t, "error", records[0].Status)
}

func TestReportTools_EveryCallWritesOneAuditEventWithoutReportContent(t *testing.T) {
	e := newReportEnv(t)

	e.validate(t, doc{"report": reportDoc()})
	e.validate(t, doc{"report": uncitedDoc()})
	e.validate(t, doc{"report": reportDoc(), "verify": true})
	e.save(t, doc{"report": reportDoc(), "slug": "audited-slug"})
	e.save(t, doc{"report": uncitedDoc(), "slug": "audited-invalid"})
	e.validate(t, doc{"report": reportDoc()})

	records := testutil.ReadAudit(t, e.h.auditDir)
	require.Len(t, records, 6)
	wantTools := []string{
		"research_validate_report", "research_validate_report", "research_validate_report",
		"research_save_report", "research_save_report", "research_validate_report",
	}
	wantStatus := []string{"ok", "ok", "ok", "ok", "error", "ok"}
	for i, rec := range records {
		assert.Equal(t, wantTools[i], rec.Tool, "record %d", i)
		assert.Equal(t, wantStatus[i], rec.Status, "record %d", i)
		assert.Regexp(t, sha256Hex, rec.ArgsHash, "record %d", i)
		assert.NotEmpty(t, rec.TS)
	}
	assert.Equal(t, records[0].ArgsHash, records[5].ArgsHash, "the same input gives the same hash")
	assert.NotEqual(t, records[0].ArgsHash, records[1].ArgsHash, "a different report gives a different hash")
	assert.NotEqual(t, records[0].ArgsHash, records[2].ArgsHash, "the verify switch is part of what is hashed")
	assert.NotEqual(t, records[3].ArgsHash, records[4].ArgsHash)
	text := testutil.ReadAuditText(t, e.h.auditDir)
	for _, content := range []string{
		"How does context cancellation", "Cancelling a parent", reportURL, reportQuote, "notes file records", "audited-slug", "audited-invalid", "searxng",
	} {
		assert.NotContains(t, text, content, "the audit log holds no report content")
	}
}

func TestReportTools_HandlersAreReachableWithoutTransport(t *testing.T) {
	e := newReportEnv(t)
	tool := e.h.tool(t, "research_validate_report")
	args, err := json.Marshal(doc{"report": reportDoc()})
	require.NoError(t, err)

	out, err := tool.Handler(bgCtx(t), args)

	require.NoError(t, err)
	encoded := jsonOf(t, out)
	assert.Contains(t, encoded, `"valid":true`)
}
