package tools_test

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/mcp"
	rconfig "github.com/MorozFir/clodus/internal/research/config"
	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/testutil"
	"github.com/MorozFir/clodus/internal/research/tools"
)

func schemaOf(t *testing.T, schema any) map[string]any {
	t.Helper()
	encoded, err := json.Marshal(schema)
	require.NoError(t, err)
	var out map[string]any
	require.NoError(t, json.Unmarshal(encoded, &out))
	return out
}

func propertiesOf(t *testing.T, schema map[string]any) map[string]any {
	t.Helper()
	props, ok := schema["properties"].(map[string]any)
	require.True(t, ok, "schema has properties: %v", schema)
	return props
}

func stringsOf(values any) []string {
	list, _ := values.([]any)
	out := make([]string, 0, len(list))
	for _, v := range list {
		out = append(out, fmt.Sprint(v))
	}
	return out
}

func TestTools_ListedWithStrictSchemas(t *testing.T) {
	h := newHarness(t, harnessOptions{providers: asProviders(fakeFor("a"))})
	session := h.connect(t)

	listed, err := session.ListTools(bgCtx(t), nil)

	require.NoError(t, err)
	byName := map[string]map[string]any{}
	outputs := map[string]map[string]any{}
	for _, tool := range listed.Tools {
		byName[tool.Name] = schemaOf(t, tool.InputSchema)
		outputs[tool.Name] = schemaOf(t, tool.OutputSchema)
		assert.NotEmpty(t, tool.Description, tool.Name)
	}
	for class, name := range toolNames {
		t.Run(name, func(t *testing.T) {
			in, ok := byName[name]
			require.True(t, ok, "%s is listed", name)
			assert.Equal(t, "object", in["type"])
			assert.Equal(t, false, in["additionalProperties"], "unknown arguments are rejected")
			assert.Equal(t, []string{"query"}, stringsOf(in["required"]))
			props := propertiesOf(t, in)
			assert.Equal(t, "string", schemaOf(t, props["query"])["type"])
			limit := schemaOf(t, props["limit"])
			assert.Equal(t, "integer", limit["type"])
			assert.EqualValues(t, 1, limit["minimum"])
			assert.EqualValues(t, 50, limit["maximum"])
			if class == provider.ClassDocs {
				assert.Equal(t, "string", schemaOf(t, props["library"])["type"])
				assert.Equal(t, "string", schemaOf(t, props["version"])["type"])
			} else {
				if class == provider.ClassCode {
					assert.Equal(t, "string", schemaOf(t, props["library"])["type"])
				} else {
					assert.NotContains(t, props, "library")
				}
				assert.NotContains(t, props, "version")
			}

			out := outputs[name]
			assert.Equal(t, "object", out["type"])
			outProps := propertiesOf(t, out)
			for _, field := range []string{"items", "served_by", "failures", "estimated_cost"} {
				assert.Contains(t, outProps, field)
				assert.Contains(t, stringsOf(out["required"]), field)
			}
			item := schemaOf(t, outProps["items"])
			assert.Equal(t, "array", item["type"])
			itemProps := propertiesOf(t, schemaOf(t, item["items"]))
			for _, field := range []string{"url", "title", "snippet", "provider", "retrieved_at"} {
				assert.Contains(t, itemProps, field)
			}
			failureProps := propertiesOf(t, schemaOf(t, schemaOf(t, outProps["failures"])["items"]))
			assert.Contains(t, failureProps, "provider")
			assert.Contains(t, failureProps, "reason")
			costProps := propertiesOf(t, schemaOf(t, outProps["estimated_cost"]))
			assert.Contains(t, costProps, "amount")
			assert.Contains(t, costProps, "currency")
		})
	}
	t.Run("research_fetch", func(t *testing.T) {
		in, ok := byName["research_fetch"]
		require.True(t, ok, "research_fetch is listed")
		assert.Equal(t, "object", in["type"])
		assert.Equal(t, false, in["additionalProperties"])
		assert.Equal(t, []string{"url"}, stringsOf(in["required"]))
		props := propertiesOf(t, in)
		assert.Equal(t, "string", schemaOf(t, props["url"])["type"])
		assert.Contains(t, props, "session_id")

		out := outputs["research_fetch"]
		assert.Equal(t, "object", out["type"])
		for _, field := range []string{"url", "final_url", "title", "text", "content_hash", "content_type", "status", "truncated", "session_id", "fetched_at"} {
			assert.Contains(t, propertiesOf(t, out), field)
		}
	})
}

func TestTools_AvailableInReadOnlyMode(t *testing.T) {
	h := newHarness(t, harnessOptions{providers: asProviders(fakeFor("a"))})
	session := h.connect(t, mcp.Options{ReadOnly: true, Logger: discardLogger()})

	listed, err := session.ListTools(bgCtx(t), nil)

	require.NoError(t, err)
	names := make([]string, 0, len(listed.Tools))
	for _, tool := range listed.Tools {
		names = append(names, tool.Name)
	}
	assert.ElementsMatch(t, []string{
		"research_web_search", "research_docs_search", "research_code_search", "research_paper_search", "research_fetch",
		"research_validate_report",
	}, names, "research tools only write a local cache and validation changes nothing, so --read-only keeps them; saving a report writes a file, so --read-only drops it")
	assert.NotContains(t, names, "research_save_report")
}

func TestSearch_ItemFieldsAndResultEnvelope(t *testing.T) {
	failing := fakeFor("a").Do(testutil.Fail(errors.New("down")))
	paid := fakeFor("b").Describe(func(d *provider.Descriptor) {
		d.Cost = provider.CostModel{Kind: provider.CostPerCall, PerCallUSD: 0.002}
	})
	h := newHarness(t, harnessOptions{providers: asProviders(failing, paid)})
	session := h.connect(t)

	res := callTool(t, session, "research_web_search", map[string]any{"query": "golang context", "limit": 5})

	out := structured(t, res)
	assert.Equal(t, "b", out["served_by"])
	assert.Equal(t, []any{map[string]any{"provider": "a", "reason": "error"}}, out["failures"])
	cost, ok := out["estimated_cost"].(map[string]any)
	require.True(t, ok)
	assert.InDelta(t, 0.002, cost["amount"], 1e-12)
	assert.Equal(t, "USD", cost["currency"])
	items, ok := out["items"].([]any)
	require.True(t, ok)
	require.Len(t, items, 2)
	for _, raw := range items {
		item, isMap := raw.(map[string]any)
		require.True(t, isMap)
		assert.NotEmpty(t, item["url"])
		assert.NotEmpty(t, item["title"])
		assert.NotEmpty(t, item["snippet"])
		assert.Equal(t, "b", item["provider"])
		retrievedAt, parseErr := time.Parse(time.RFC3339, fmt.Sprint(item["retrieved_at"]))
		require.NoError(t, parseErr, "retrieved_at is an RFC 3339 timestamp")
		assert.True(t, testutil.FixedNow.Equal(retrievedAt))
	}
	require.Equal(t, 1, paid.Calls())
	query := paid.Queries()[0]
	assert.Equal(t, provider.ClassWeb, query.Class)
	assert.Equal(t, "golang context", query.Text)
	assert.Equal(t, 5, query.Limit)

	var fromText map[string]any
	require.NoError(t, json.Unmarshal([]byte(resultText(t, res)), &fromText), "the text content is the JSON of the same result")
	assert.Equal(t, out, fromText)
}

func TestSearch_FailuresIsAnEmptyArrayWhenNothingFailed(t *testing.T) {
	h := newHarness(t, harnessOptions{providers: asProviders(fakeFor("a"))})
	session := h.connect(t)

	out := structured(t, callTool(t, session, "research_web_search", map[string]any{"query": "x"}))

	assert.Equal(t, []any{}, out["failures"])
	assert.Equal(t, "a", out["served_by"])
}

func TestSearch_EachToolRoutesItsClass(t *testing.T) {
	for class, name := range toolNames {
		t.Run(name, func(t *testing.T) {
			fake := fakeFor("a")
			h := newHarness(t, harnessOptions{providers: asProviders(fake)})
			session := h.connect(t)

			out := structured(t, callTool(t, session, name, map[string]any{"query": "needle"}))

			assert.Equal(t, "a", out["served_by"])
			require.Equal(t, 1, fake.Calls())
			assert.Equal(t, class, fake.Queries()[0].Class)
			assert.Equal(t, "needle", fake.Queries()[0].Text)
		})
	}
}

func TestSearch_RejectsUnknownArgumentAndOutOfRangeLimit(t *testing.T) {
	tests := []struct {
		name string
		tool string
		args map[string]any
	}{
		{"unknown argument", "research_web_search", map[string]any{"query": "x", "extra": true}},
		{"missing query", "research_web_search", map[string]any{"limit": 3}},
		{"query of wrong type", "research_web_search", map[string]any{"query": 7}},
		{"limit zero", "research_web_search", map[string]any{"query": "x", "limit": 0}},
		{"limit negative", "research_web_search", map[string]any{"query": "x", "limit": -1}},
		{"limit above range", "research_code_search", map[string]any{"query": "x", "limit": 51}},
		{"limit not an integer", "research_paper_search", map[string]any{"query": "x", "limit": 2.5}},
		{"limit as text", "research_web_search", map[string]any{"query": "x", "limit": "5"}},
		{"library on a tool without versions", "research_web_search", map[string]any{"query": "x", "library": "gin"}},
		{"version on a tool without versions", "research_code_search", map[string]any{"query": "x", "version": "1"}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			fake := fakeFor("a")
			session := newHarness(t, harnessOptions{providers: asProviders(fake)}).connect(t)

			res := callTool(t, session, tt.tool, tt.args)

			assert.True(t, res.IsError)
			assert.NotEmpty(t, resultText(t, res))
			assert.Zero(t, fake.Calls(), "no provider is called for invalid input")
		})
	}
	t.Run("limit bounds are accepted", func(t *testing.T) {
		fake := fakeFor("a")
		session := newHarness(t, harnessOptions{providers: asProviders(fake)}).connect(t)

		for _, limit := range []int{1, 50} {
			res := callTool(t, session, "research_web_search", map[string]any{"query": "x", "limit": limit})
			assert.False(t, res.IsError, "limit %d", limit)
		}
	})
}

func TestSearch_OutputValidatesAgainstOutputSchema(t *testing.T) {
	failing := fakeFor("a").Do(testutil.Fail(errors.New("down")))
	serving := fakeFor("b").Describe(func(d *provider.Descriptor) { d.SupportsVersions = false })
	h := newHarness(t, harnessOptions{providers: asProviders(failing, serving)})
	for class, name := range toolNames {
		t.Run(name, func(t *testing.T) {
			tool := h.tool(t, name)
			args := map[string]any{"query": "needle"}
			if class == provider.ClassDocs {
				args["library"] = "gin"
				args["version"] = "1.9"
			}
			raw, err := json.Marshal(args)
			require.NoError(t, err)

			out, err := tool.Handler(bgCtx(t), raw)

			require.NoError(t, err)
			validateAgainst(t, tool.Output, out)
		})
	}
}

func TestDocs_VersionPassedToVersionAwareProvider(t *testing.T) {
	aware := fakeFor("aware").Describe(func(d *provider.Descriptor) { d.SupportsVersions = true })
	session := newHarness(t, harnessOptions{providers: asProviders(aware)}).connect(t)

	out := structured(t, callTool(t, session, "research_docs_search", map[string]any{"query": "routing", "library": "gin", "version": "1.9.1"}))

	require.Equal(t, 1, aware.Calls())
	query := aware.Queries()[0]
	assert.Equal(t, provider.ClassDocs, query.Class)
	assert.Equal(t, "gin", query.Library)
	assert.Equal(t, "1.9.1", query.Version)
	assert.NotContains(t, stringsOf(out["notes"]), "version-ignored:aware")
}

func TestDocs_VersionIgnoredWithNote(t *testing.T) {
	plain := fakeFor("plain").Describe(func(d *provider.Descriptor) { d.SupportsVersions = false })
	session := newHarness(t, harnessOptions{providers: asProviders(plain)}).connect(t)

	out := structured(t, callTool(t, session, "research_docs_search", map[string]any{"query": "routing", "library": "gin", "version": "1.9.1"}))

	require.Equal(t, 1, plain.Calls())
	assert.Empty(t, plain.Queries()[0].Version, "the version is not passed to a provider without version support")
	assert.Contains(t, stringsOf(out["notes"]), "version-ignored:plain")
	assert.Equal(t, "plain", out["served_by"])
}

func TestTool_AllFailedReturnsIsErrorWithProviderList(t *testing.T) {
	a := fakeFor("a").Do(testutil.Fail(errors.New("boom")))
	b := fakeFor("b").Do(testutil.Empty())
	session := newHarness(t, harnessOptions{providers: asProviders(a, b)}).connect(t)

	res := callTool(t, session, "research_web_search", map[string]any{"query": "x"})

	assert.True(t, res.IsError)
	assert.Equal(t, "all providers failed: a: error; b: empty", resultText(t, res))
}

func TestTool_NoProviderForClassNamesTheClass(t *testing.T) {
	session := newHarness(t, harnessOptions{providers: asProviders(testutil.NewFake("web-only", provider.ClassWeb))}).connect(t)

	res := callTool(t, session, "research_paper_search", map[string]any{"query": "x"})

	assert.True(t, res.IsError)
	assert.Equal(t, "no provider for class paper", resultText(t, res))
}

func TestTool_AllFailedMessageHasNoPathsOrStack(t *testing.T) {
	cwd, err := os.Getwd()
	require.NoError(t, err)
	leaky := errors.New("dial tcp 10.1.2.3:443: " + cwd + "/client.go:88 goroutine 17 [running]: api_key=sk-live-123")
	a := fakeFor("a").Do(testutil.Fail(leaky))
	b := fakeFor("b").Do(testutil.Fail(fmt.Errorf("wrapped: %w", leaky)))
	session := newHarness(t, harnessOptions{providers: asProviders(a, b)}).connect(t)

	res := callTool(t, session, "research_web_search", map[string]any{"query": "x"})

	assert.True(t, res.IsError)
	text := resultText(t, res)
	assert.Equal(t, "all providers failed: a: error; b: error", text)
	for _, leaked := range []string{cwd, ".go:", "goroutine", "sk-live", "10.1.2.3", "[running]"} {
		assert.NotContains(t, text, leaked)
	}
}

func TestTool_AllFailedErrorIsNotLoggedAsInternalFailure(t *testing.T) {
	a := fakeFor("a").Do(testutil.Fail(errors.New("boom")))
	logs := &logSink{}
	session := newHarness(t, harnessOptions{providers: asProviders(a)}).connect(t, mcp.Options{Logger: logs.logger()})

	res := callTool(t, session, "research_web_search", map[string]any{"query": "x"})

	assert.True(t, res.IsError)
	assert.Equal(t, "all providers failed: a: error", resultText(t, res))
	assert.NotContains(t, logs.String(), "level=ERROR", "an expected routing failure is not an internal error")
}

func TestFetchTool_ReturnsPageFields(t *testing.T) {
	srv := articleServer(t)
	h := newHarness(t, harnessOptions{policy: testutil.AllowServers(srv)})
	session := h.connect(t)
	target := srv.URL + "/articles/queues"

	res := callTool(t, session, "research_fetch", map[string]any{"url": target})

	out := structured(t, res)
	assert.Equal(t, target, out["url"])
	assert.Equal(t, target, out["final_url"])
	assert.Equal(t, "Designing Resilient Queues", out["title"])
	assert.Contains(t, fmt.Sprint(out["text"]), "dead-letter queue")
	assert.NotContains(t, fmt.Sprint(out["text"]), "Pricing and plans")
	assert.Len(t, fmt.Sprint(out["content_hash"]), 64)
	assert.Contains(t, fmt.Sprint(out["content_type"]), "text/html")
	assert.Equal(t, "ok", out["status"])
	assert.Equal(t, false, out["truncated"])
	assert.NotEmpty(t, out["session_id"])
	fetchedAt, err := time.Parse(time.RFC3339, fmt.Sprint(out["fetched_at"]))
	require.NoError(t, err)
	assert.True(t, testutil.FixedNow.Equal(fetchedAt))
	tool := h.tool(t, "research_fetch")
	validateAgainst(t, tool.Output, out)
}

func TestFetchTool_WritesFetchLogRow(t *testing.T) {
	srv := articleServer(t)
	h := newHarness(t, harnessOptions{policy: testutil.AllowServers(srv)})
	session := h.connect(t)
	target := srv.URL + "/articles/queues"

	t.Run("with an explicit session", func(t *testing.T) {
		out := structured(t, callTool(t, session, "research_fetch", map[string]any{"url": target, "session_id": "session-one"}))

		assert.Equal(t, "session-one", out["session_id"])
		rows, err := h.log.Entries(bgCtx(t), "session-one")
		require.NoError(t, err)
		require.Len(t, rows, 1)
		assert.Equal(t, "session-one", rows[0].SessionID)
		assert.Equal(t, target, rows[0].URL)
		assert.Equal(t, target, rows[0].FinalURL)
		assert.Equal(t, out["text"], rows[0].Text, "the log keeps the normalized text that was returned")
		assert.Equal(t, out["content_hash"], rows[0].ContentHash)
		assert.Equal(t, "ok", rows[0].Status)
		assert.True(t, testutil.FixedNow.Equal(rows[0].FetchedAt))
	})
	t.Run("with the generated session", func(t *testing.T) {
		out := structured(t, callTool(t, session, "research_fetch", map[string]any{"url": target}))

		generated := fmt.Sprint(out["session_id"])
		require.NotEmpty(t, generated)
		rows, err := h.log.Entries(bgCtx(t), generated)
		require.NoError(t, err)
		assert.Len(t, rows, 1)
	})
}

func TestFetchTool_UnsupportedContentStillLogged(t *testing.T) {
	srv := newPageServer(t, "application/pdf", "sample.pdf")
	h := newHarness(t, harnessOptions{policy: testutil.AllowServers(srv)})
	session := h.connect(t)

	res := callTool(t, session, "research_fetch", map[string]any{"url": srv.URL + "/paper.pdf", "session_id": "pdf-session"})

	out := structured(t, res)
	assert.Equal(t, "unsupported-content", out["status"])
	assert.Equal(t, "application/pdf", out["content_type"])
	rows, err := h.log.Entries(bgCtx(t), "pdf-session")
	require.NoError(t, err)
	require.Len(t, rows, 1)
	assert.Equal(t, "unsupported-content", rows[0].Status)
}

func TestFetchTool_RejectedURLsNameReasonCode(t *testing.T) {
	var hits int
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits++
		switch r.URL.Path {
		case "/loop":
			http.Redirect(w, r, "/loop", http.StatusFound)
		default:
			http.NotFound(w, r)
		}
	}))
	t.Cleanup(srv.Close)
	limits := rconfig.FetchSettings{MaxBytes: 1 << 20, TimeoutSeconds: 5, MaxRedirects: 2}
	h := newHarness(t, harnessOptions{policy: testutil.AllowServers(srv), fetchLimits: &limits})
	session := h.connect(t)
	tests := []struct {
		name string
		url  string
		code string
	}{
		{"scheme", "file:///etc/passwd", "scheme"},
		{"private address", "http://10.0.0.1/secret", "private-address"},
		{"metadata address", "http://169.254.169.254/latest/meta-data/", "private-address"},
		{"redirects", srv.URL + "/loop", "redirects"},
		{"http status", srv.URL + "/missing", "http-status"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			res := callTool(t, session, "research_fetch", map[string]any{"url": tt.url, "session_id": "rejected"})

			assert.True(t, res.IsError)
			text := resultText(t, res)
			assert.Contains(t, text, tt.code)
			assert.NotContains(t, text, "goroutine")
			assert.NotContains(t, text, ".go:")
		})
	}
	rows, err := h.log.Entries(bgCtx(t), "rejected")
	require.NoError(t, err)
	assert.Empty(t, rows, "rejected fetches leave no log row")
	assert.Positive(t, hits)
}

func TestFetchTool_InvalidArgumentsAreRejected(t *testing.T) {
	session := newHarness(t, harnessOptions{}).connect(t)
	for name, args := range map[string]map[string]any{
		"missing url":       {"session_id": "s"},
		"unknown argument":  {"url": "https://example.test/", "depth": 2},
		"url of wrong type": {"url": 5},
	} {
		t.Run(name, func(t *testing.T) {
			res := callTool(t, session, "research_fetch", args)

			assert.True(t, res.IsError)
		})
	}
}

func TestService_SessionIDDefaultsOncePerServiceAndCanBeOverridden(t *testing.T) {
	srv := articleServer(t)
	policy := testutil.AllowServers(srv)
	first := newHarness(t, harnessOptions{policy: policy})
	second := newHarness(t, harnessOptions{policy: policy})
	fixed := newHarness(t, harnessOptions{policy: policy, serviceOpts: []tools.Option{tools.WithSessionID("configured-session")}})

	one, err := first.svc.Fetch(bgCtx(t), toolsFetchInput(srv.URL+"/a", ""))
	require.NoError(t, err)
	two, err := first.svc.Fetch(bgCtx(t), toolsFetchInput(srv.URL+"/b", ""))
	require.NoError(t, err)
	other, err := second.svc.Fetch(bgCtx(t), toolsFetchInput(srv.URL+"/a", ""))
	require.NoError(t, err)
	explicit, err := first.svc.Fetch(bgCtx(t), toolsFetchInput(srv.URL+"/c", "client-chosen"))
	require.NoError(t, err)
	configured, err := fixed.svc.Fetch(bgCtx(t), toolsFetchInput(srv.URL+"/a", ""))
	require.NoError(t, err)

	assert.NotEmpty(t, one.SessionID)
	assert.Equal(t, one.SessionID, two.SessionID, "one service is one connection and one session")
	assert.NotEqual(t, one.SessionID, other.SessionID, "another service gets another session")
	assert.Equal(t, "client-chosen", explicit.SessionID)
	assert.Equal(t, "configured-session", configured.SessionID, "WithSessionID sets the default")
	rows, err := first.log.Entries(bgCtx(t), one.SessionID)
	require.NoError(t, err)
	assert.Len(t, rows, 2)
}

func TestService_FetchRejectionIsAToolErrorWithReasonCode(t *testing.T) {
	h := newHarness(t, harnessOptions{})

	_, err := h.svc.Fetch(bgCtx(t), toolsFetchInput("ftp://example.test/file", ""))

	var toolErr *mcp.ToolError
	require.ErrorAs(t, err, &toolErr)
	assert.Contains(t, toolErr.Text, "scheme")
}

func TestService_SearchRoutingFailureIsAToolError(t *testing.T) {
	h := newHarness(t, harnessOptions{providers: asProviders(fakeFor("a").Do(testutil.Fail(errors.New("boom"))))})

	_, err := h.svc.Search(bgCtx(t), provider.ClassWeb, toolsSearchInput("x"))

	var toolErr *mcp.ToolError
	require.ErrorAs(t, err, &toolErr)
	assert.Equal(t, "all providers failed: a: error", toolErr.Text)
}

func TestService_SearchPassesLimitLibraryAndVersion(t *testing.T) {
	aware := fakeFor("aware").Describe(func(d *provider.Descriptor) { d.SupportsVersions = true })
	h := newHarness(t, harnessOptions{providers: asProviders(aware)})
	in := toolsSearchInput("routing")
	in.Limit = 7
	in.Library = "gin"
	in.Version = "1.9"

	out, err := h.svc.Search(bgCtx(t), provider.ClassDocs, in)

	require.NoError(t, err)
	assert.Equal(t, "aware", out.ServedBy)
	require.Equal(t, 1, aware.Calls())
	assert.Equal(t, provider.Query{Class: provider.ClassDocs, Text: "routing", Limit: 7, Library: "gin", Version: "1.9"}, aware.Queries()[0])
}
