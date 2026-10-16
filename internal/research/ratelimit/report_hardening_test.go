package ratelimit_test

import (
	"context"
	"fmt"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/ratelimit"
)

func TestReport_DayIsTheDayOfTheCounts(t *testing.T) {
	var calls atomic.Int32
	clock := func() time.Time {
		// EN: the first two reads (the admission and the daily query) happen just before midnight UTC.
		// RU: первые два чтения (допуск и дневной запрос) происходят незадолго до полуночи UTC.
		if calls.Add(1) <= 2 {
			return time.Date(2026, 10, 16, 23, 59, 59, 999_000_000, time.UTC)
		}
		return time.Date(2026, 10, 17, 0, 0, 0, 0, time.UTC)
	}
	tracker := ratelimit.NewTracker(openStore(t).DB(), ratelimit.WithTrackerClock(clock), ratelimit.WithSessionID("s"))
	require.NoError(t, tracker.Admit(context.Background(), "p", 0))

	report, err := ratelimit.NewReporter(tracker, nil, nil).Report(context.Background(), "s")

	require.NoError(t, err)
	require.Len(t, report.Providers, 1)
	assert.Equal(t, 1, report.Providers[0].RequestsToday)
	assert.Equal(t, "2026-10-16", report.Day, "the day names the day whose counts are listed")
}

func TestTracker_MalformedFailureTimeNamesTheProvider(t *testing.T) {
	ctx := context.Background()
	store := openStore(t)
	tracker := ratelimit.NewTracker(store.DB(), ratelimit.WithSessionID("s"))
	require.NoError(t, tracker.Admit(ctx, "good", 0))
	_, err := store.DB().ExecContext(ctx, `INSERT INTO usage_failure (provider, reason, at) VALUES (?, ?, ?)`, "bad", "error", "not-a-time")
	require.NoError(t, err)

	_, err = tracker.Usage(ctx, "s")

	require.Error(t, err)
	assert.Contains(t, err.Error(), `"bad"`, "the error names the provider whose stored row is malformed")
}

func TestUsageCommand_JSONOutputHasNoRawControlCharacters(t *testing.T) {
	cases := []struct {
		name string
		id   string
	}{
		{"C1 operating system command and string terminator", "p\u009d0;owned\u009c"},
		{"C1 control sequence introducer", "p\u009b2J"},
		{"first C1 control", "p\u0080"},
		{"last C1 control", "p\u009f"},
		{"delete character", "p\x7f"},
		{"C0 escape", "p\x1b[2J"},
		{"line separator", "p q"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			e := newEnv(t, nil)
			src := ratelimit.NewSource()
			src.Bind(ratelimit.NewReporter(e.tracker, map[string]ratelimit.Limit{tc.id: {Rate: 1, Interval: time.Second}}, registryOf(t)))

			out, _, err := runUsage(t, src, "--json")

			require.NoError(t, err)
			for _, r := range out {
				if r == '\n' && strings.HasSuffix(out, "\n") {
					continue
				}
				assert.False(t, r < 0x20 || (r >= 0x7f && r <= 0x9f) || r == 0x2028 || r == 0x2029,
					"raw control character U+%04X in JSON output %q", r, out)
			}
			providers, ok := decodeObject(t, []byte(out))["providers"].([]any)
			require.True(t, ok)
			require.Len(t, providers, 1)
			assert.Equal(t, tc.id, providers[0].(map[string]any)["provider"], "escaping keeps the decoded value")
		})
	}
}

func TestUsageCommand_TextOutputHasNoRawControlCharacters(t *testing.T) {
	for r := rune(0x80); r <= 0x9f; r++ {
		t.Run(fmt.Sprintf("U+%04X", r), func(t *testing.T) {
			e := newEnv(t, nil)
			id := "p" + string(r) + "q"
			src := ratelimit.NewSource()
			src.Bind(ratelimit.NewReporter(e.tracker, map[string]ratelimit.Limit{id: {Rate: 1, Interval: time.Second}}, registryOf(t)))

			out, _, err := runUsage(t, src)

			require.NoError(t, err)
			assert.NotContains(t, out, string(r), "raw control character in the text output")
		})
	}
}
