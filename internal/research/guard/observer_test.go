package guard_test

import (
	"context"
	"encoding/json"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/guard"
	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/router"
	"github.com/MorozFir/clodus/internal/research/testutil"
)

// EN: auditLine is one decoded line of the audit log including the provider fields.
// RU: auditLine - одна декодированная строка журнала аудита, включая поля провайдера.
type auditLine struct {
	TS       string  `json:"ts"`
	Tool     string  `json:"tool"`
	ArgsHash string  `json:"args_hash"`
	Status   string  `json:"status"`
	Provider string  `json:"provider"`
	CostUSD  float64 `json:"cost_usd"`
}

func readAuditLines(t *testing.T, dir string) []auditLine {
	t.Helper()
	var out []auditLine
	for _, raw := range strings.Split(strings.TrimSpace(testutil.ReadAuditText(t, dir)), "\n") {
		if raw == "" {
			continue
		}
		var line auditLine
		require.NoError(t, json.Unmarshal([]byte(raw), &line), raw)
		out = append(out, line)
	}
	return out
}

func serpDescriptor() provider.Descriptor {
	return provider.Descriptor{
		ID:      "serp",
		Classes: []provider.Class{provider.ClassWeb, provider.ClassDocs, provider.ClassCode, provider.ClassPaper},
		Cost:    provider.CostModel{Kind: provider.CostPerCall, PerCallUSD: 0.002},
	}
}

func attemptOf(d provider.Descriptor, q provider.Query) router.Attempt {
	return router.Attempt{Provider: d, Query: q}
}

func openPolicy() *guard.Policy { return guard.NewPolicy(guard.Settings{}, endpointsOf()) }

func TestAuditObserver_WritesLineForServedCall(t *testing.T) {
	logger, dir := testutil.OpenAudit(t)
	observe := guard.NewAuditObserver(logger, openPolicy())
	q := provider.Query{Class: provider.ClassWeb, Text: "go generics tutorial", Limit: 5}

	err := observe(t.Context(), attemptOf(serpDescriptor(), q),
		router.Outcome{Called: true, Cost: router.Cost{Amount: 0.002, Currency: "USD"}})

	require.NoError(t, err)
	lines := readAuditLines(t, dir)
	require.Len(t, lines, 1)
	assert.Equal(t, "research_web_search", lines[0].Tool)
	assert.Equal(t, "serp", lines[0].Provider)
	assert.Equal(t, "ok", lines[0].Status)
	assert.InDelta(t, 0.002, lines[0].CostUSD, 1e-12)
	assert.Regexp(t, "^[0-9a-f]{64}$", lines[0].ArgsHash)
	assert.NotEmpty(t, lines[0].TS)
}

func TestAuditObserver_WritesLineForFailedCall(t *testing.T) {
	logger, dir := testutil.OpenAudit(t)
	observe := guard.NewAuditObserver(logger, openPolicy())

	require.NoError(t, observe(t.Context(), attemptOf(serpDescriptor(), provider.Query{Class: provider.ClassCode, Text: "q"}),
		router.Outcome{Reason: router.ReasonTimeout, Called: true}))
	require.NoError(t, observe(t.Context(), attemptOf(serpDescriptor(), provider.Query{Class: provider.ClassPaper, Text: "q"}),
		router.Outcome{Reason: router.ReasonError, Called: true}))

	lines := readAuditLines(t, dir)
	require.Len(t, lines, 2)
	assert.Equal(t, "research_code_search", lines[0].Tool)
	assert.Equal(t, "timeout", lines[0].Status)
	assert.Equal(t, "research_paper_search", lines[1].Tool)
	assert.Equal(t, "error", lines[1].Status)
	assert.Zero(t, lines[0].CostUSD, "a failed call costs nothing")
	assert.Equal(t, "serp", lines[1].Provider)
}

func TestAuditObserver_LineHasNoQueryContent(t *testing.T) {
	logger, dir := testutil.OpenAudit(t)
	observe := guard.NewAuditObserver(logger, openPolicy())
	q := provider.Query{Class: provider.ClassDocs, Text: "confidential merger plan", Library: "internal-billing-lib", Version: "v9.9.9"}

	require.NoError(t, observe(t.Context(), attemptOf(serpDescriptor(), q), router.Outcome{Called: true}))

	text := testutil.ReadAuditText(t, dir)
	require.NotEmpty(t, text, "a line is written")
	for _, content := range []string{"confidential", "merger", "internal-billing-lib", "v9.9.9"} {
		assert.NotContains(t, text, content, "the audit line holds no query content")
	}
}

func TestAuditObserver_ArgsHashCoversProviderAndQuery(t *testing.T) {
	logger, dir := testutil.OpenAudit(t)
	observe := guard.NewAuditObserver(logger, openPolicy())
	base := provider.Query{Class: provider.ClassWeb, Text: "alpha"}
	other := serpDescriptor()
	other.ID = "other"
	calls := []struct {
		d provider.Descriptor
		q provider.Query
	}{
		{serpDescriptor(), base},
		{serpDescriptor(), base},
		{other, base},
		{serpDescriptor(), provider.Query{Class: provider.ClassWeb, Text: "beta"}},
		{serpDescriptor(), provider.Query{Class: provider.ClassWeb, Text: "alpha", Library: "lib"}},
		{serpDescriptor(), provider.Query{Class: provider.ClassDocs, Text: "alpha"}},
	}

	for _, c := range calls {
		require.NoError(t, observe(t.Context(), attemptOf(c.d, c.q), router.Outcome{Called: true}))
	}

	lines := readAuditLines(t, dir)
	require.Len(t, lines, len(calls))
	assert.Equal(t, lines[0].ArgsHash, lines[1].ArgsHash, "the same attempt gives the same hash")
	for i := 2; i < len(lines); i++ {
		assert.NotEqual(t, lines[0].ArgsHash, lines[i].ArgsHash, "call %d differs in provider, query or class", i)
	}
}

func TestAuditObserver_SkipsRejectedAttempt(t *testing.T) {
	logger, dir := testutil.OpenAudit(t)
	observe := guard.NewAuditObserver(logger, openPolicy())
	q := provider.Query{Class: provider.ClassWeb, Text: "q"}

	require.NoError(t, observe(t.Context(), attemptOf(serpDescriptor(), q), router.Outcome{Reason: "local-only", Called: false}))
	assert.Empty(t, readAuditLines(t, dir), "a rejected attempt made no external call and writes no line")

	require.NoError(t, observe(t.Context(), attemptOf(serpDescriptor(), q), router.Outcome{Called: true}))
	assert.Len(t, readAuditLines(t, dir), 1, "an attempt that called the provider writes a line")
}

func TestAuditObserver_SkipsLocalProvider(t *testing.T) {
	logger, dir := testutil.OpenAudit(t)
	local := guard.NewPolicy(guard.Settings{LocalOnly: true, LocalProviders: []string{"searx"}}, endpointsOf())
	observe := guard.NewAuditObserver(logger, local)
	searx := provider.Descriptor{ID: "searx", Classes: []provider.Class{provider.ClassWeb}}
	q := provider.Query{Class: provider.ClassWeb, Text: "q"}

	require.NoError(t, observe(t.Context(), attemptOf(searx, q), router.Outcome{Called: true}))
	assert.Empty(t, readAuditLines(t, dir), "a self-hosted provider is not audited as an external call")

	require.NoError(t, observe(t.Context(), attemptOf(serpDescriptor(), q), router.Outcome{Called: true}))
	lines := readAuditLines(t, dir)
	require.Len(t, lines, 1)
	assert.Equal(t, "serp", lines[0].Provider)
}

func TestAuditObserver_SkipsLocalProviderByLoopbackBaseURL(t *testing.T) {
	logger, dir := testutil.OpenAudit(t)
	p := guard.NewPolicy(guard.Settings{LocalOnly: true}, endpointsOf("searx", "http://127.0.0.1:8080"), guard.WithResolver(newResolver()))
	observe := guard.NewAuditObserver(logger, p)
	q := provider.Query{Class: provider.ClassWeb, Text: "q"}

	require.NoError(t, observe(t.Context(), attemptOf(provider.Descriptor{ID: "searx"}, q), router.Outcome{Called: true}))
	require.NoError(t, observe(t.Context(), attemptOf(provider.Descriptor{ID: "hosted"}, q), router.Outcome{Called: true}))

	lines := readAuditLines(t, dir)
	require.Len(t, lines, 1)
	assert.Equal(t, "hosted", lines[0].Provider)
}

func TestAuditObserver_WritesAfterCancellation(t *testing.T) {
	logger, dir := testutil.OpenAudit(t)
	observe := guard.NewAuditObserver(logger, openPolicy())
	ctx, cancel := context.WithCancel(t.Context())
	cancel()

	err := observe(ctx, attemptOf(serpDescriptor(), provider.Query{Class: provider.ClassWeb, Text: "q"}),
		router.Outcome{Reason: router.ReasonError, Called: true})

	require.NoError(t, err, "a cancelled request still gets its audit line")
	lines := readAuditLines(t, dir)
	require.Len(t, lines, 1)
	assert.Equal(t, "error", lines[0].Status)
}

func TestAuditObserver_WriteFailureIsReturned(t *testing.T) {
	logger, _ := testutil.OpenAudit(t)
	require.NoError(t, logger.Close())
	observe := guard.NewAuditObserver(logger, openPolicy())

	err := observe(t.Context(), attemptOf(serpDescriptor(), provider.Query{Class: provider.ClassWeb, Text: "q"}),
		router.Outcome{Called: true})

	require.Error(t, err, "a failed audit write is not hidden")
	assert.ErrorIs(t, err, os.ErrClosed)
}

func TestAuditObserver_RetryAfterRateLimitIsSeparateLine(t *testing.T) {
	logger, dir := testutil.OpenAudit(t)
	calls := 0
	serp := testutil.NewFake("serp", provider.ClassWeb).
		Describe(func(d *provider.Descriptor) {
			d.Cost = provider.CostModel{Kind: provider.CostPerCall, PerCallUSD: 0.002}
		}).
		Do(func(ctx context.Context, q provider.Query) (provider.Response, error) {
			calls++
			if calls == 1 {
				return provider.Response{}, &provider.RateLimitError{RetryAfter: time.Second}
			}
			return testutil.Succeed("serp", 1)(ctx, q)
		})
	reg, settings := testutil.NewRegistry(t, serp)
	noWait := func(ctx context.Context, _ time.Duration) error { return ctx.Err() }
	r := router.New(reg, settings, router.WithSleep(noWait), router.WithClock(testutil.FixedClock()),
		router.WithObservers(guard.NewAuditObserver(logger, guard.NewPolicy(guard.Settings{}, guard.NewRegistryEndpoints(reg)))))

	res, err := r.Route(t.Context(), webQuery("q"))

	require.NoError(t, err)
	assert.Equal(t, "serp", res.ServedBy)
	lines := readAuditLines(t, dir)
	require.Len(t, lines, 2, "the retry is a separate external call")
	assert.Equal(t, "rate-limited", lines[0].Status)
	assert.Zero(t, lines[0].CostUSD)
	assert.Equal(t, "ok", lines[1].Status)
	assert.InDelta(t, 0.002, lines[1].CostUSD, 1e-12)
	assert.Equal(t, lines[0].ArgsHash, lines[1].ArgsHash, "both attempts carry the same arguments")
}

func TestAuditObserver_EmptyQueryStillWritesLine(t *testing.T) {
	logger, dir := testutil.OpenAudit(t)
	observe := guard.NewAuditObserver(logger, openPolicy())

	require.NoError(t, observe(t.Context(), attemptOf(serpDescriptor(), provider.Query{Class: provider.ClassWeb}), router.Outcome{Called: true}))

	assert.Len(t, readAuditLines(t, dir), 1, "an empty query still gives a line")
}
