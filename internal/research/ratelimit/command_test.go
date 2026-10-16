package ratelimit_test

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/spf13/cobra"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/cli"
	"github.com/MorozFir/clodus/internal/research/ratelimit"
)

// EN: runUsage runs `clodus research usage <args>` over the source and returns the streams and the error.
// RU: runUsage выполняет `clodus research usage <args>` поверх источника и возвращает потоки и ошибку.
func runUsage(t *testing.T, src *ratelimit.Source, args ...string) (stdout, stderr string, err error) {
	t.Helper()
	root := usageRoot(src)
	var out, errOut bytes.Buffer
	root.SetOut(&out)
	root.SetErr(&errOut)
	root.SetArgs(append([]string{"research", "usage"}, args...))
	err = root.ExecuteContext(context.Background())
	return out.String(), errOut.String(), err
}

func usageRoot(src *ratelimit.Source) *cobra.Command {
	group := &cobra.Command{Use: "research"}
	group.AddCommand(ratelimit.NewUsageCommand(src))
	return cli.NewRoot(cli.RootParams{Commands: []cli.Command{{Group: "research", Cmd: group}}})
}

// EN: usageFixture binds a source to a reporter over a store with known counts of two sessions.
// RU: usageFixture привязывает источник к Reporter поверх хранилища с известными счетчиками двух сессий.
func usageFixture(t *testing.T) (*env, *ratelimit.Source) {
	t.Helper()
	limits := map[string]ratelimit.Limit{"a": {Rate: 5, Interval: time.Minute, MaxWait: 10 * time.Second, Quota: 100}}
	e := newEnv(t, limits)
	ctx := context.Background()
	other := ratelimit.NewTracker(e.store.DB(), ratelimit.WithTrackerClock(e.clock.Now), ratelimit.WithSessionID("s-other"))
	admitAll(t, e.tracker, "a", 0, 3)
	admitAll(t, other, "a", 0, 4)
	require.NoError(t, e.tracker.RecordFailure(ctx, "a", "timeout"))
	src := ratelimit.NewSource()
	src.Bind(ratelimit.NewReporter(e.tracker, limits, registryOf(t, "a", "b")))
	return e, src
}

func decodeObject(t *testing.T, raw []byte) map[string]any {
	t.Helper()
	var v map[string]any
	require.NoError(t, json.Unmarshal(raw, &v))
	return v
}

func keysOf(m map[string]any) []string {
	keys := make([]string, 0, len(m))
	for k := range m {
		keys = append(keys, k)
	}
	return keys
}

func TestUsageCommand_JSONOutputSchema(t *testing.T) {
	_, src := usageFixture(t)

	stdout, stderr, err := runUsage(t, src, "--json")

	require.NoError(t, err)
	assert.Empty(t, stderr)
	assert.True(t, strings.HasSuffix(stdout, "\n"))
	assert.Equal(t, 1, strings.Count(stdout, "\n"), "the report is one line on stdout")
	top := decodeObject(t, []byte(stdout))
	assert.ElementsMatch(t, []string{"day", "session", "providers"}, keysOf(top))
	assert.Equal(t, "2026-10-16", top["day"])
	assert.Equal(t, "s-main", top["session"])
	providers, ok := top["providers"].([]any)
	require.True(t, ok, "providers is an array")
	require.Len(t, providers, 2)
	a, ok := providers[0].(map[string]any)
	require.True(t, ok)
	assert.ElementsMatch(t, []string{"provider", "requests_today", "requests_session", "rate", "quota", "last_failure"}, keysOf(a))
	assert.Equal(t, "a", a["provider"])
	assert.EqualValues(t, 7, a["requests_today"])
	assert.EqualValues(t, 3, a["requests_session"])
	assert.EqualValues(t, 100, a["quota"])
	rate, ok := a["rate"].(map[string]any)
	require.True(t, ok, "rate is an object for a configured limit")
	assert.ElementsMatch(t, []string{"requests", "interval_seconds"}, keysOf(rate))
	assert.EqualValues(t, 5, rate["requests"])
	assert.EqualValues(t, 60, rate["interval_seconds"])
	failure, ok := a["last_failure"].(map[string]any)
	require.True(t, ok, "last_failure is an object after a failure")
	assert.ElementsMatch(t, []string{"reason", "at"}, keysOf(failure))
	assert.Equal(t, "timeout", failure["reason"])
	at, perr := time.Parse(time.RFC3339Nano, failure["at"].(string))
	require.NoError(t, perr)
	assert.True(t, at.Equal(epoch))
	b, ok := providers[1].(map[string]any)
	require.True(t, ok)
	assert.Equal(t, "b", b["provider"])
	assert.Nil(t, b["rate"], "rate is null without a configured limit")
	assert.Nil(t, b["last_failure"], "last_failure is null without a failure")
	assert.EqualValues(t, 0, b["quota"])
	assert.EqualValues(t, 0, b["requests_today"])
	assert.EqualValues(t, 0, b["requests_session"])
}

func TestUsageCommand_TextOutput(t *testing.T) {
	_, src := usageFixture(t)

	stdout, stderr, err := runUsage(t, src)

	require.NoError(t, err)
	assert.Empty(t, stderr)
	assert.False(t, json.Valid([]byte(stdout)), "without --json the output is a table, not JSON: %q", stdout)
	assert.Contains(t, stdout, "2026-10-16")
	assert.Contains(t, stdout, "s-main")
	var line string
	for _, l := range strings.Split(stdout, "\n") {
		if strings.Contains(l, "timeout") {
			line = l
		}
	}
	require.NotEmpty(t, line, "the row of provider a shows its last failure reason: %q", stdout)
	fields := strings.Fields(line)
	assert.Contains(t, fields, "a")
	assert.Contains(t, fields, "7", "requests today")
	assert.Contains(t, fields, "3", "requests this session")
	assert.Contains(t, fields, "100", "quota")
	assert.Contains(t, stdout, "b", "providers without activity are listed")
}

func TestUsageCommand_TextOutputNeutralisesControlCharacters(t *testing.T) {
	e := newEnv(t, nil)
	hostile := "evil\x1b]0;title\x07\u009b31m"
	require.NoError(t, e.tracker.Admit(context.Background(), hostile, 0))
	require.NoError(t, e.tracker.RecordFailure(context.Background(), hostile, "bad\x1b[2Jreason"))
	src := ratelimit.NewSource()
	src.Bind(ratelimit.NewReporter(e.tracker, nil, registryOf(t)))

	text, _, err := runUsage(t, src)
	asJSON, _, jsonErr := runUsage(t, src, "--json")

	require.NoError(t, err)
	assert.False(t, strings.ContainsAny(text, "\x1b\x07\u009b"), "no terminal control character reaches the text output: %q", text)
	assert.Contains(t, text, "�", "the replacement stays visible")
	assert.Contains(t, text, "evil")
	require.NoError(t, jsonErr)
	assert.False(t, strings.ContainsAny(asJSON, "\x1b\x07"), "JSON escapes control characters")
	report := decodeObject(t, []byte(asJSON))
	providers, ok := report["providers"].([]any)
	require.True(t, ok)
	require.Len(t, providers, 1)
	first, ok := providers[0].(map[string]any)
	require.True(t, ok)
	assert.Equal(t, hostile, first["provider"], "JSON keeps the stored text")
}

func TestUsageCommand_SessionFlagSelectsSession(t *testing.T) {
	_, src := usageFixture(t)

	stdout, _, err := runUsage(t, src, "--json", "--session", "s-other")
	require.NoError(t, err)
	byDefault, _, defaultErr := runUsage(t, src, "--json")
	require.NoError(t, defaultErr)

	chosen := decodeObject(t, []byte(stdout))
	assert.Equal(t, "s-other", chosen["session"])
	a := firstProvider(t, chosen)
	assert.EqualValues(t, 4, a["requests_session"], "the counts of the chosen session")
	assert.EqualValues(t, 7, a["requests_today"], "today's count covers every session")
	assert.EqualValues(t, 3, firstProvider(t, decodeObject(t, []byte(byDefault)))["requests_session"], "without the flag: the current session")
}

func firstProvider(t *testing.T, report map[string]any) map[string]any {
	t.Helper()
	providers, ok := report["providers"].([]any)
	require.True(t, ok)
	require.NotEmpty(t, providers)
	first, ok := providers[0].(map[string]any)
	require.True(t, ok)
	return first
}

func TestUsageCommand_UnknownSessionReportsZero(t *testing.T) {
	_, src := usageFixture(t)

	stdout, _, err := runUsage(t, src, "--json", "--session", "never-used")

	require.NoError(t, err)
	report := decodeObject(t, []byte(stdout))
	assert.Equal(t, "never-used", report["session"])
	assert.EqualValues(t, 0, firstProvider(t, report)["requests_session"])
	assert.EqualValues(t, 7, firstProvider(t, report)["requests_today"])
}

func TestUsageCommand_EmptySessionIsUsageError(t *testing.T) {
	_, src := usageFixture(t)

	stdout, _, err := runUsage(t, src, "--json", "--session", "")

	require.Error(t, err)
	assert.True(t, cli.IsUsage(err), "an empty explicit session is a usage error: %v", err)
	assert.Equal(t, cli.ExitUsage, cli.ExitCode(err))
	assert.Contains(t, err.Error(), "--session")
	assert.Empty(t, stdout)
}

func TestUsageCommand_BadInvocationIsUsageError(t *testing.T) {
	_, src := usageFixture(t)

	_, _, unknownFlag := runUsage(t, src, "--bogus")
	_, _, badBool := runUsage(t, src, "--json=maybe")
	_, _, missingValue := runUsage(t, src, "--session")
	_, _, positional := runUsage(t, src, "extra")

	for name, err := range map[string]error{"unknown flag": unknownFlag, "bad boolean": badBool, "missing value": missingValue, "positional argument": positional} {
		require.Error(t, err, name)
		assert.Equal(t, cli.ExitUsage, cli.ExitCode(err), "%s exits with 2: %v", name, err)
	}
}

func TestUsageCommand_DefaultSessionIsCurrentProcess(t *testing.T) {
	store := openStore(t)
	process := ratelimit.NewTracker(store.DB())
	admitAll(t, process, "p", 0, 3)
	src := ratelimit.NewSource()
	src.Bind(ratelimit.NewReporter(process, nil, registryOf(t, "p")))
	fresh := ratelimit.NewTracker(store.DB())
	freshSrc := ratelimit.NewSource()
	freshSrc.Bind(ratelimit.NewReporter(fresh, nil, registryOf(t, "p")))

	current, _, err := runUsage(t, src, "--json")
	freshOut, _, freshErr := runUsage(t, freshSrc, "--json")

	require.NoError(t, err)
	require.NoError(t, freshErr)
	report := decodeObject(t, []byte(current))
	require.NotEmpty(t, process.SessionID())
	assert.Equal(t, process.SessionID(), report["session"])
	assert.EqualValues(t, 3, firstProvider(t, report)["requests_session"])
	freshReport := decodeObject(t, []byte(freshOut))
	assert.Equal(t, fresh.SessionID(), freshReport["session"])
	assert.NotEqual(t, process.SessionID(), freshReport["session"])
	assert.EqualValues(t, 0, firstProvider(t, freshReport)["requests_session"], "a fresh process reports 0 for its session")
	assert.EqualValues(t, 3, firstProvider(t, freshReport)["requests_today"])
}

func TestUsageCommand_UnboundSourceIsNotReady(t *testing.T) {
	_, _, err := runUsage(t, ratelimit.NewSource(), "--json")

	require.ErrorIs(t, err, ratelimit.ErrNotReady)
	assert.False(t, cli.IsUsage(err))
	assert.Equal(t, cli.ExitError, cli.ExitCode(err))
}

func TestUsageCommand_ReportFailureIsReturnedWithoutOutput(t *testing.T) {
	e, src := usageFixture(t)
	_, _, err := runUsage(t, src, "--json")
	require.NoError(t, err, "the command works before the failure")
	require.NoError(t, e.store.Close())

	stdout, _, err := runUsage(t, src, "--json")

	require.Error(t, err)
	assert.False(t, cli.IsUsage(err))
	assert.NotErrorIs(t, err, ratelimit.ErrNotImplemented)
	assert.Empty(t, stdout)
}

// EN: failingWriter is a stream that rejects every write.
// RU: failingWriter - поток, отклоняющий любую запись.
type failingWriter struct{}

func (failingWriter) Write([]byte) (int, error) { return 0, errors.New("sink closed") }

func TestUsageCommand_WriteFailureIsReturned(t *testing.T) {
	_, src := usageFixture(t)
	for _, args := range [][]string{{"--json"}, {}} {
		root := usageRoot(src)
		root.SetOut(failingWriter{})
		root.SetErr(failingWriter{})
		root.SetArgs(append([]string{"research", "usage"}, args...))

		err := root.ExecuteContext(context.Background())

		require.Error(t, err, "args %v", args)
		assert.False(t, cli.IsUsage(err))
		assert.NotErrorIs(t, err, ratelimit.ErrNotImplemented)
	}
}

func TestUsageCommand_EndedContextStopsTheReport(t *testing.T) {
	_, src := usageFixture(t)
	root := usageRoot(src)
	var out bytes.Buffer
	root.SetOut(&out)
	root.SetArgs([]string{"research", "usage", "--json"})
	require.NoError(t, root.ExecuteContext(context.Background()), "the command works with a live context")
	out.Reset()
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	root = usageRoot(src)
	root.SetOut(&out)
	root.SetArgs([]string{"research", "usage", "--json"})

	err := root.ExecuteContext(ctx)

	require.Error(t, err)
	assert.ErrorIs(t, err, context.Canceled)
	assert.Empty(t, out.String())
}
