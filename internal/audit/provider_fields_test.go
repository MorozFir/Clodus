package audit_test

import (
	"encoding/json"
	"regexp"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/audit"
)

// EN: readSingleLine writes the event to a fresh log and returns its only line.
// RU: readSingleLine пишет событие в новый журнал и возвращает его единственную строку.
func readSingleLine(t *testing.T, ev audit.Event) string {
	t.Helper()
	dir := t.TempDir()
	logger, err := audit.Open(dir)
	require.NoError(t, err)
	t.Cleanup(func() { _ = logger.Close() })

	require.NoError(t, logger.Write(t.Context(), ev))

	lines := readLines(t, dir)
	require.Len(t, lines, 1)
	return lines[0]
}

func TestWrite_ProviderEventHasProviderAndCost(t *testing.T) {
	line := readSingleLine(t, audit.Event{
		Tool: "research_web_search", ArgsHash: "abc123", Status: "ok", Provider: "serp", CostUSD: 0.0025,
	})

	var decoded map[string]any
	require.NoError(t, json.Unmarshal([]byte(line), &decoded))
	assert.Equal(t, "research_web_search", decoded["tool"])
	assert.Equal(t, "abc123", decoded["args_hash"])
	assert.Equal(t, "ok", decoded["status"])
	assert.Equal(t, "serp", decoded["provider"])
	assert.InDelta(t, 0.0025, decoded["cost_usd"], 1e-12)
	assert.NotEmpty(t, decoded["ts"])
	assert.Len(t, decoded, 6, "ts, tool, args_hash, status, provider and cost_usd")
}

func TestWrite_ZeroCostIsWritten(t *testing.T) {
	line := readSingleLine(t, audit.Event{Tool: "research_code_search", ArgsHash: "h", Status: "error", Provider: "free", CostUSD: 0})

	var decoded map[string]any
	require.NoError(t, json.Unmarshal([]byte(line), &decoded))
	require.Contains(t, decoded, "cost_usd", "a zero cost is written, not omitted")
	assert.InDelta(t, 0.0, decoded["cost_usd"], 0)
	assert.Equal(t, "free", decoded["provider"])
}

func TestWrite_EventWithoutProviderUnchanged(t *testing.T) {
	dir := t.TempDir()
	logger, err := audit.Open(dir)
	require.NoError(t, err)
	t.Cleanup(func() { _ = logger.Close() })

	require.NoError(t, logger.Write(t.Context(), audit.Event{Tool: "research_fetch", ArgsHash: "deadbeef", Status: "ok", CostUSD: 1}))
	require.NoError(t, logger.Write(t.Context(), audit.Event{Tool: "research_web_search", ArgsHash: "cafe", Status: "ok", Provider: "serp"}))

	lines := readLines(t, dir)
	require.Len(t, lines, 2)
	assert.Regexp(t, regexp.MustCompile(`^\{"ts":"[^"]+","tool":"research_fetch","args_hash":"deadbeef","status":"ok"\}$`), lines[0],
		"the line is exactly what it was before the provider fields existed")
	assert.Contains(t, lines[1], `"provider":"serp"`, "a later event with a provider carries the new fields")
}
