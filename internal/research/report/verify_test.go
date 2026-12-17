package report_test

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"testing"
	"testing/fstest"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/report"
)

func verifyOpts(source report.Source, files fstest.MapFS, fix bool) report.VerifyOptions {
	opts := report.VerifyOptions{Source: source, Fix: fix}
	if files != nil {
		opts.Files = files
	}
	return opts
}

// EN: externalReport builds a valid report with one external citation per given quote on the same page.
// RU: externalReport строит допустимый отчет с одной внешней цитатой на каждую заданную цитату одной страницы.
func externalReport(quotes ...string) report.Report {
	r := sampleReport()
	r.Findings = []report.Finding{{Claim: "A claim.", Confidence: report.ConfidenceHigh}}
	for _, q := range quotes {
		r.Findings[0].Citations = append(r.Findings[0].Citations, report.Citation{URL: urlGoBlog, RetrievedAt: "2026-10-11T09:20:00Z", Quote: q})
	}
	return r
}

func verifyOne(t *testing.T, page report.Page, quote string) []report.CitationFailure {
	t.Helper()
	src := newMapSource(map[string]report.Page{urlGoBlog: page})
	res, err := report.Verify(context.Background(), externalReport(quote), verifyOpts(src, nil, false))
	require.NoError(t, err)
	return res.Failures
}

// EN: ctxFiles holds the file cited by the sample report; the cited line 12 is the one that declares WithCancel.
// RU: ctxFiles содержит файл, цитируемый образцом отчета; цитируемая строка 12 объявляет WithCancel.
func ctxFiles() fstest.MapFS {
	body := strings.Repeat("// filler\n", 11) + "func WithCancel() {}\n"
	return fstest.MapFS{"internal/ctx/ctx.go": {Data: []byte(body)}}
}

func TestVerify_FetchedUrlWithQuotePasses(t *testing.T) {
	src := newMapSource(map[string]report.Page{
		urlGoBlog: {Text: pageGoBlog},
		urlSpec:   {Text: "The deadline of a context is the point in time"},
	})
	files := ctxFiles()
	in := sampleReport()

	res, err := report.Verify(context.Background(), in, verifyOpts(src, files, false))

	require.NoError(t, err)
	assert.Empty(t, res.Failures)
	assertSameJSON(t, in, res.Report)
	assert.ElementsMatch(t, []string{urlGoBlog, urlSpec}, src.lookups(), "each external citation is looked up")
}

func TestVerify_UrlMissingFromFetchLogFailsAsNotFetched(t *testing.T) {
	src := newMapSource(map[string]report.Page{urlGoBlog: {Text: pageGoBlog}})
	files := ctxFiles()
	in := sampleReport()

	res, err := report.Verify(context.Background(), in, verifyOpts(src, files, false))

	require.NoError(t, err)
	assert.Equal(t, []report.CitationFailure{{Finding: 1, Citation: 0, Reason: report.ReasonNotFetched}}, res.Failures)
	assertSameJSON(t, in, res.Report)
}

func TestVerify_NotFetchedWinsOverQuoteCheck(t *testing.T) {
	src := newMapSource(map[string]report.Page{})

	res, err := report.Verify(context.Background(), externalReport(quoteGoBlog), verifyOpts(src, nil, false))

	require.NoError(t, err)
	assert.Equal(t, []report.CitationFailure{{Finding: 0, Citation: 0, Reason: report.ReasonNotFetched}}, res.Failures)
}

func TestVerify_SourceErrorIsReturned(t *testing.T) {
	_, err := report.Verify(context.Background(), externalReport(quoteGoBlog), report.VerifyOptions{Source: failingSource{}})

	requireFailure(t, err)
	assert.ErrorIs(t, err, errSourceDown)
}

func TestVerify_QuoteMatchesAfterWhitespaceAndCaseNormalization(t *testing.T) {
	t.Run("different case", func(t *testing.T) {
		assert.Empty(t, verifyOne(t, report.Page{Text: pageGoBlog}, "CANCELING A CONTEXT CANCELS ALL contexts derived from IT"))
	})
	t.Run("whitespace runs and newlines", func(t *testing.T) {
		assert.Empty(t, verifyOne(t, report.Page{Text: "alpha   beta\n\n\tgamma delta"}, "alpha\nbeta  gamma\t\tdelta"))
	})
	t.Run("non-breaking space", func(t *testing.T) {
		assert.Empty(t, verifyOne(t, report.Page{Text: "alpha\u00a0beta gamma"}, "alpha beta\u00a0gamma"))
	})
	t.Run("non-latin case", func(t *testing.T) {
		assert.Empty(t, verifyOne(t, report.Page{Text: "ПРИВЕТ   мир and École"}, "привет МИР and école"))
	})
	t.Run("leading and trailing whitespace of the quote", func(t *testing.T) {
		assert.Empty(t, verifyOne(t, report.Page{Text: "alpha beta gamma"}, "  beta\n"))
	})
	t.Run("quote is the whole page", func(t *testing.T) {
		assert.Empty(t, verifyOne(t, report.Page{Text: "Exactly this."}, "exactly   this."))
	})
	t.Run("exact quote", func(t *testing.T) {
		assert.Empty(t, verifyOne(t, report.Page{Text: pageGoBlog}, quoteGoBlog))
	})
}

func TestVerify_QuoteAbsentFromFetchedPageFails(t *testing.T) {
	want := []report.CitationFailure{{Finding: 0, Citation: 0, Reason: report.ReasonQuoteNotFound}}
	t.Run("different words", func(t *testing.T) {
		assert.Equal(t, want, verifyOne(t, report.Page{Text: pageGoBlog}, "Contexts are never cancelled"))
	})
	t.Run("extra word inside the quote", func(t *testing.T) {
		assert.Equal(t, want, verifyOne(t, report.Page{Text: "alpha beta gamma"}, "alpha very beta"))
	})
	t.Run("words in another order", func(t *testing.T) {
		assert.Equal(t, want, verifyOne(t, report.Page{Text: "alpha beta gamma"}, "gamma beta"))
	})
	t.Run("whitespace removed inside a word boundary", func(t *testing.T) {
		assert.Equal(t, want, verifyOne(t, report.Page{Text: "alpha beta"}, "alphabeta"))
	})
	t.Run("page of an entry without text", func(t *testing.T) {
		assert.Equal(t, want, verifyOne(t, report.Page{Text: ""}, quoteGoBlog))
	})
	t.Run("quote of whitespace only", func(t *testing.T) {
		assert.Equal(t, want, verifyOne(t, report.Page{Text: "alpha beta"}, " \n\t "))
	})
}

func TestVerify_TruncatedPageHasItsOwnReason(t *testing.T) {
	t.Run("quote absent from a truncated page", func(t *testing.T) {
		got := verifyOne(t, report.Page{Text: "the visible beginning of a long page", Truncated: true}, "text beyond the cut")

		assert.Equal(t, []report.CitationFailure{{Finding: 0, Citation: 0, Reason: report.ReasonQuoteNotFoundTruncated}}, got)
	})
	t.Run("quote present in a truncated page", func(t *testing.T) {
		assert.Empty(t, verifyOne(t, report.Page{Text: "the visible beginning of a long page", Truncated: true}, "VISIBLE beginning"))
	})
	t.Run("quote absent from a complete page", func(t *testing.T) {
		got := verifyOne(t, report.Page{Text: "the whole page"}, "text beyond the cut")

		assert.Equal(t, []report.CitationFailure{{Finding: 0, Citation: 0, Reason: report.ReasonQuoteNotFound}}, got)
	})
}

// EN: numberedFile is a file whose line n holds the token tok-NN, for n from 1 to total.
// RU: numberedFile - файл, в строке n которого лежит токен tok-NN, для n от 1 до total.
func numberedFile(total int) fstest.MapFS {
	var sb strings.Builder
	for n := 1; n <= total; n++ {
		fmt.Fprintf(&sb, "line tok-%02d end\n", n)
	}
	return fstest.MapFS{"pkg/file.go": {Data: []byte(sb.String())}}
}

func internalReport(location, quote string) report.Report {
	r := sampleReport()
	r.Findings = []report.Finding{{
		Claim:      "An internal claim.",
		Confidence: report.ConfidenceMedium,
		Citations:  []report.Citation{{Location: location, Quote: quote}},
	}}
	return r
}

func verifyInternal(t *testing.T, files fstest.MapFS, location, quote string) []report.CitationFailure {
	t.Helper()
	res, err := report.Verify(context.Background(), internalReport(location, quote), verifyOpts(newMapSource(nil), files, false))
	require.NoError(t, err)
	return res.Failures
}

func TestVerify_InternalQuoteMustBeWithinThreeLinesOfTheCitedLine(t *testing.T) {
	files := numberedFile(20)
	notFound := []report.CitationFailure{{Finding: 0, Citation: 0, Reason: report.ReasonQuoteNotFound}}
	t.Run("quote on the cited line", func(t *testing.T) {
		assert.Empty(t, verifyInternal(t, files, "pkg/file.go:10", "tok-10"))
	})
	t.Run("three lines before", func(t *testing.T) {
		assert.Empty(t, verifyInternal(t, files, "pkg/file.go:10", "tok-07"))
	})
	t.Run("three lines after", func(t *testing.T) {
		assert.Empty(t, verifyInternal(t, files, "pkg/file.go:10", "tok-13"))
	})
	t.Run("four lines before", func(t *testing.T) {
		assert.Equal(t, notFound, verifyInternal(t, files, "pkg/file.go:10", "tok-06"))
	})
	t.Run("four lines after", func(t *testing.T) {
		assert.Equal(t, notFound, verifyInternal(t, files, "pkg/file.go:10", "tok-14"))
	})
	t.Run("far away line", func(t *testing.T) {
		assert.Equal(t, notFound, verifyInternal(t, files, "pkg/file.go:2", "tok-19"))
	})
	t.Run("first line reaches line four", func(t *testing.T) {
		assert.Empty(t, verifyInternal(t, files, "pkg/file.go:1", "tok-04"))
	})
	t.Run("first line does not reach line five", func(t *testing.T) {
		assert.Equal(t, notFound, verifyInternal(t, files, "pkg/file.go:1", "tok-05"))
	})
	t.Run("last line reaches line seventeen", func(t *testing.T) {
		assert.Empty(t, verifyInternal(t, files, "pkg/file.go:20", "tok-17"))
	})
	t.Run("last line does not reach line sixteen", func(t *testing.T) {
		assert.Equal(t, notFound, verifyInternal(t, files, "pkg/file.go:20", "tok-16"))
	})
	t.Run("window is clipped at the end of the file", func(t *testing.T) {
		assert.Empty(t, verifyInternal(t, files, "pkg/file.go:22", "tok-20"))
	})
	t.Run("line far beyond the file", func(t *testing.T) {
		got := verifyInternal(t, files, "pkg/file.go:500", "tok-20")

		require.Len(t, got, 1)
		assert.Contains(t, []report.Reason{report.ReasonQuoteNotFound, report.ReasonInvalidLocation}, got[0].Reason)
	})
	t.Run("case and whitespace differences", func(t *testing.T) {
		assert.Empty(t, verifyInternal(t, files, "pkg/file.go:10", "  LINE   TOK-09\tend "))
	})
	t.Run("quote spanning lines inside the window", func(t *testing.T) {
		assert.Empty(t, verifyInternal(t, files, "pkg/file.go:10", "tok-09 end\nline tok-10 end"))
	})
	t.Run("quote spanning lines across the window edge", func(t *testing.T) {
		assert.Equal(t, notFound, verifyInternal(t, files, "pkg/file.go:10", "tok-13 end line tok-14"))
	})
	t.Run("quote that is not in the file", func(t *testing.T) {
		assert.Equal(t, notFound, verifyInternal(t, files, "pkg/file.go:10", "no such text"))
	})
	t.Run("windows line endings", func(t *testing.T) {
		crlf := fstest.MapFS{"pkg/file.go": {Data: []byte("one\r\ntwo\r\nthree marker\r\nfour\r\n")}}

		assert.Empty(t, verifyInternal(t, crlf, "pkg/file.go:4", "three marker"))
	})
}

func TestVerify_InternalLocationWithUnusableFormIsInvalid(t *testing.T) {
	invalid := func(t *testing.T, location string) {
		t.Helper()
		files := &recordingFS{inner: fstest.MapFS{
			"secret.txt":  {Data: []byte("tok-01\n")},
			"pkg/ok.go":   {Data: []byte("tok-01\n")},
			"a/b/../c.go": {Data: []byte("tok-01\n")},
		}}

		res, err := report.Verify(context.Background(), internalReport(location, "tok-01"), report.VerifyOptions{Files: files})

		require.NoError(t, err)
		assert.Equal(t, []report.CitationFailure{{Finding: 0, Citation: 0, Reason: report.ReasonInvalidLocation}}, res.Failures)
		assert.Empty(t, files.opened(), "an unusable location never reaches the file system")
	}
	t.Run("parent traversal", func(t *testing.T) { invalid(t, "../secret.txt:1") })
	t.Run("traversal inside the path", func(t *testing.T) { invalid(t, "pkg/../../secret.txt:1") })
	t.Run("absolute path", func(t *testing.T) { invalid(t, "/etc/passwd:1") })
	t.Run("current directory prefix", func(t *testing.T) { invalid(t, "./pkg/ok.go:1") })
	t.Run("repeated separators", func(t *testing.T) { invalid(t, "pkg//ok.go:1") })
	t.Run("traversal that cancels out", func(t *testing.T) { invalid(t, "a/b/../c.go:1") })
	t.Run("no line", func(t *testing.T) { invalid(t, "pkg/ok.go") })
	t.Run("zero line", func(t *testing.T) { invalid(t, "pkg/ok.go:0") })
	t.Run("negative line", func(t *testing.T) { invalid(t, "pkg/ok.go:-4") })
	t.Run("non numeric line", func(t *testing.T) { invalid(t, "pkg/ok.go:first") })
	t.Run("empty path", func(t *testing.T) { invalid(t, ":3") })
	t.Run("empty location", func(t *testing.T) { invalid(t, "") })
}

func TestVerify_InternalFileMissingFails(t *testing.T) {
	files := numberedFile(5)

	got := verifyInternal(t, files, "pkg/missing.go:2", "tok-02")

	assert.Equal(t, []report.CitationFailure{{Finding: 0, Citation: 0, Reason: report.ReasonFileNotFound}}, got)
}

func TestVerify_InternalCitationDoesNotUseTheFetchLog(t *testing.T) {
	src := newMapSource(nil)

	res, err := report.Verify(context.Background(), internalReport("pkg/file.go:3", "tok-03"), verifyOpts(src, numberedFile(5), false))

	require.NoError(t, err)
	assert.Empty(t, res.Failures)
	assert.Empty(t, src.lookups())
}

func TestVerify_ExternalCitationDoesNotReadFiles(t *testing.T) {
	files := &recordingFS{inner: numberedFile(5)}
	src := newMapSource(map[string]report.Page{urlGoBlog: {Text: pageGoBlog}})

	res, err := report.Verify(context.Background(), externalReport(quoteGoBlog), report.VerifyOptions{Source: src, Files: files})

	require.NoError(t, err)
	assert.Empty(t, res.Failures)
	assert.Empty(t, files.opened())
}

func TestVerify_FailuresAreListedInReportOrder(t *testing.T) {
	r := sampleReport()
	r.Findings = []report.Finding{
		{Claim: "first", Confidence: report.ConfidenceLow, Citations: []report.Citation{
			{URL: urlGoBlog, RetrievedAt: "2026-10-11T09:20:00Z", Quote: "absent words"},
			{URL: urlGoBlog, RetrievedAt: "2026-10-11T09:20:00Z", Quote: quoteGoBlog},
			{Location: "pkg/file.go:1", Quote: "tok-15"},
		}},
		{Claim: "second", Confidence: report.ConfidenceLow, Citations: []report.Citation{
			{URL: "https://never.example.test/", RetrievedAt: "2026-10-11T09:20:00Z", Quote: "x"},
		}},
	}
	src := newMapSource(map[string]report.Page{urlGoBlog: {Text: pageGoBlog}})

	res, err := report.Verify(context.Background(), r, verifyOpts(src, numberedFile(20), false))

	require.NoError(t, err)
	assert.Equal(t, []report.CitationFailure{
		{Finding: 0, Citation: 0, Reason: report.ReasonQuoteNotFound},
		{Finding: 0, Citation: 2, Reason: report.ReasonQuoteNotFound},
		{Finding: 1, Citation: 0, Reason: report.ReasonNotFetched},
	}, res.Failures)
}

func TestVerify_WithoutFixKeepsFailedCitations(t *testing.T) {
	in := externalReport("absent words", quoteGoBlog)
	src := newMapSource(map[string]report.Page{urlGoBlog: {Text: pageGoBlog}})

	res, err := report.Verify(context.Background(), in, verifyOpts(src, nil, false))

	require.NoError(t, err)
	require.Len(t, res.Failures, 1)
	assertSameJSON(t, in, res.Report)
	assert.False(t, res.Report.Findings[0].Unverified)
}

// EN: fixFixture has a finding with a good and a bad citation, a finding with bad citations only and a clean finding.
// RU: fixFixture содержит находку с хорошей и плохой цитатой, находку только с плохими цитатами и чистую находку.
func fixFixture() (report.Report, *mapSource) {
	r := sampleReport()
	r.Findings = []report.Finding{
		{Claim: "mixed", Confidence: report.ConfidenceHigh, Citations: []report.Citation{
			{URL: "https://never.example.test/", RetrievedAt: "2026-10-11T09:20:00Z", Quote: "x"},
			{URL: urlGoBlog, RetrievedAt: "2026-10-11T09:20:00Z", Quote: quoteGoBlog},
		}},
		{Claim: "all bad", Confidence: report.ConfidenceMedium, Citations: []report.Citation{
			{URL: urlGoBlog, RetrievedAt: "2026-10-11T09:20:00Z", Quote: "absent words"},
			{URL: "https://never.example.test/2", RetrievedAt: "2026-10-11T09:20:00Z", Quote: "y"},
		}},
		{Claim: "clean", Confidence: report.ConfidenceLow, Citations: []report.Citation{
			{URL: urlGoBlog, RetrievedAt: "2026-10-11T09:20:00Z", Quote: "defines the Context type"},
		}},
	}
	return r, newMapSource(map[string]report.Page{urlGoBlog: {Text: pageGoBlog}})
}

func TestVerify_FixRemovesFailedCitationsAndMarksUncitedFindings(t *testing.T) {
	in, src := fixFixture()

	res, err := report.Verify(context.Background(), in, verifyOpts(src, nil, true))

	require.NoError(t, err)
	assert.Equal(t, []report.CitationFailure{
		{Finding: 0, Citation: 0, Reason: report.ReasonNotFetched},
		{Finding: 1, Citation: 0, Reason: report.ReasonQuoteNotFound},
		{Finding: 1, Citation: 1, Reason: report.ReasonNotFetched},
	}, res.Failures, "the removed citations are listed by their place in the input report")
	got := res.Report.Findings
	require.Len(t, got, 3)
	assert.Equal(t, []report.Citation{in.Findings[0].Citations[1]}, got[0].Citations)
	assert.False(t, got[0].Unverified, "a finding that keeps a citation stays verified")
	assert.Empty(t, got[1].Citations)
	assert.True(t, got[1].Unverified, "a finding left without citations is marked unverified")
	assert.Equal(t, in.Findings[2], got[2])
	assert.Equal(t, in.Findings[1].Claim, got[1].Claim)
	assert.Equal(t, in.Findings[1].Confidence, got[1].Confidence)
	require.NoError(t, report.ValidateReport(res.Report), "the repaired report passes validation")
	data, err := json.Marshal(res.Report)
	require.NoError(t, err)
	_, err = report.Validate(data)
	require.NoError(t, err)
}

func TestVerify_FixLeavesNoFailingCitation(t *testing.T) {
	in, src := fixFixture()
	first, err := report.Verify(context.Background(), in, verifyOpts(src, nil, true))
	require.NoError(t, err)

	second, err := report.Verify(context.Background(), first.Report, verifyOpts(src, nil, false))

	require.NoError(t, err)
	assert.Empty(t, second.Failures)
}

func TestVerify_FixDoesNotMutateTheInput(t *testing.T) {
	in, src := fixFixture()
	before := reportJSON(t, in)

	res, err := report.Verify(context.Background(), in, verifyOpts(src, nil, true))

	require.NoError(t, err)
	assert.JSONEq(t, string(before), string(reportJSON(t, in)), "the input report is unchanged")
	require.NotEmpty(t, res.Report.Findings)
	res.Report.Findings[2].Claim = "changed after the call"
	res.Report.Findings[2].Citations[0].Quote = "changed after the call"
	assert.JSONEq(t, string(before), string(reportJSON(t, in)), "the result does not share storage with the input")
}

func TestVerify_FixOnCleanReportChangesNothing(t *testing.T) {
	in := externalReport(quoteGoBlog)
	src := newMapSource(map[string]report.Page{urlGoBlog: {Text: pageGoBlog}})

	res, err := report.Verify(context.Background(), in, verifyOpts(src, nil, true))

	require.NoError(t, err)
	assert.Empty(t, res.Failures)
	assertSameJSON(t, in, res.Report)
}

func TestVerify_FixKeepsAnAlreadyUnverifiedFinding(t *testing.T) {
	in := externalReport(quoteGoBlog)
	in.Findings = append(in.Findings, report.Finding{Claim: "kept unverified", Confidence: report.ConfidenceLow, Unverified: true, Citations: []report.Citation{}})
	src := newMapSource(map[string]report.Page{urlGoBlog: {Text: pageGoBlog}})

	res, err := report.Verify(context.Background(), in, verifyOpts(src, nil, true))

	require.NoError(t, err)
	assert.Empty(t, res.Failures)
	assert.True(t, res.Report.Findings[1].Unverified)
	assert.Empty(t, res.Report.Findings[1].Citations)
	require.NoError(t, report.ValidateReport(res.Report))
}

func TestVerify_FixRepairsInternalCitations(t *testing.T) {
	r := internalReport("pkg/file.go:10", "tok-02")

	res, err := report.Verify(context.Background(), r, verifyOpts(newMapSource(nil), numberedFile(20), true))

	require.NoError(t, err)
	assert.Equal(t, []report.CitationFailure{{Finding: 0, Citation: 0, Reason: report.ReasonQuoteNotFound}}, res.Failures)
	assert.True(t, res.Report.Findings[0].Unverified)
	assert.Empty(t, res.Report.Findings[0].Citations)
}
