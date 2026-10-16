---
stage: implement
bolt: research-gateway-rate-limits
created: 2026-10-16T14:00:00Z
---

# Implementation Notes - research-gateway

## Summary

The stubs of package `internal/research/ratelimit` are replaced by a sliding-window limiter on the standard library, a
state.db tracker with an atomic daily quota, published default limits, a usage reporter and the `research usage`
subcommand. The `research` command now collects an fx group of extra subcommands, and `research.Module` registers
`ratelimit.Module`. All bolt tests pass; the only failing test in the checked packages is
`internal/research/module_test.go::TestModule_CLIGroupIsResearch`, which asserts exactly five subcommands (conflict below).

## Files Changed

- [x] `internal/research/ratelimit/limits.go` - `Limit`, `DefaultMaxWait`, `Resolve` (defaults overlaid by user entries as a whole, validation naming provider and key, upper bounds rate 1000000, interval and max wait 86400 s), `ErrInvalidLimit`; `ErrNotImplemented` is kept only because locked tests reference it.
- [x] `internal/research/ratelimit/defaults.go` - table of the four published defaults (arxiv, github, context7, deepwiki) with source URLs, `DefaultLimits`, `DefaultSources`, `DefaultSettings`, `DefaultConfigYAML` (research.limits with a source comment per provider; deepwiki marked unpublished).
- [x] `internal/research/ratelimit/limiter.go` - `Rejection` (error, `FailureReason`, `Is` for the sentinels), `Limiter` with per-provider sliding window under a mutex, bounded wait by `MaxWait`, quota admission through the tracker, `Observe`.
- [x] `internal/research/ratelimit/tracker.go` - `Tracker` over state.db: `Admit` (one parameterised upsert with a conditional update for the daily count, plus the session count in the same transaction), `RecordFailure`, `Usage`, `Migration` (embedded), `NewTrackerFromStore`, random session id.
- [x] `internal/research/ratelimit/migrations/00001_create_usage.sql` - tables `usage_daily`, `usage_session`, `usage_failure`.
- [x] `internal/research/ratelimit/usage.go` - `Reporter.Report`: union of registry entries, configured limits and recorded activity, sorted by provider id, with rate, quota and last failure.
- [x] `internal/research/ratelimit/command.go` - late-bound `Source`, `usage [--session ID] [--json]` command, JSON line output, text table with control-character neutralising, empty explicit session as a usage error.
- [x] `internal/research/ratelimit/module.go` - `Module`: resolved limits, source, tracker, limiter, reporter, decorator via `router.AsDecorator`, `state.AsMigration`, `tools.AsSubcommand`.
- [x] `internal/research/config/config.go` - `Settings.Limits` decoded under the key `limits` (strict decoding is inherited from the section decoder).
- [x] `internal/research/tools/subcommands.go` - `AsSubcommand` registering a command constructor into `SubcommandsGroup`.
- [x] `internal/research/tools/commands.go` - `NewCommandFromSource` takes an fx parameter struct (source and the subcommand group) and attaches every group member to the `research` command.
- [x] `internal/research/module.go` - registers `ratelimit.Module`.

## Decisions

- **Daily quota atomicity**: one INSERT ... ON CONFLICT DO UPDATE statement whose update branch has a WHERE guard on the quota; zero affected rows means quota exhausted. The statement runs in an immediate transaction (state.db setting) together with the session counter upsert, so a rejected attempt stores nothing. Alternative of read-then-write was rejected because it is not atomic across processes.
- **Fail closed**: any database error from `Admit` is wrapped and returned without query text, so the router skips the provider instead of calling it; the limiter also admits uncounted providers only through `Admit`.
- **Slot release**: a window slot taken before the quota check is released when the quota or the database rejects the attempt, so rejected attempts consume no rate slot either.
- **Context errors**: a context ending during the wait is returned wrapped with `%w` (classifiable by `errors.Is`), is not recorded as a failure and is not a `Rejection`.
- **Rejection recording**: the limiter records `rate-limit` and `quota` itself through the tracker; a failure to record is dropped so that it does not replace the rejection.
- **Binding the reporter**: the decorator constructor depends on `*Reporter`, so building the router (only done for invocations that open the storage) binds the reporter to the `Source` of the usage command.
- **Usage set**: `Tracker.Usage` lists providers with today's counts, session counts or a recorded failure; the reporter adds registry entries and configured limits.
- **Text output**: tab-separated table; newline is neutralised too so a stored value cannot forge a row.

## Deviations

None from `vc-01-plan.md`. `NewCommandFromSource` signature changed from a source argument to an fx parameter struct (needed to collect the optional group; only fx callers exist).

## Conflicts Raised

- `internal/research/module_test.go::TestModule_CLIGroupIsResearch` (criterion `class-routing-and-fallback#AC-4`): asserts exactly five research subcommands; the `usage` subcommand is added by `provider-usage-report#AC-1`. Raised with `aidlc-gate conflict` after all other tests passed.

## Green Gate

- Last green report: not run by the implementer.
- Attempts in this round: 1

## Dependencies Added

None. `gopkg.in/yaml.v3` was already in `go.mod`; `go.mod` and `go.sum` are unchanged.

## Developer Notes

- The in-memory window is per process; only the daily quota is shared between processes.
- `router.AsObserver` wiring to `Limiter.Observe` is left to the integration with the guard bolt.

## Round 1 fixes

- `internal/research/ratelimit/limiter.go` (`takeSlot`): the wait for a slot is bounded in total. The deadline is fixed from the first wait (`now + max_wait`) and the slept time is accumulated; when the next wait would pass either bound the attempt is skipped with the rate-limit reason and the rejection is recorded. Previously each re-sleep was compared with `max_wait` separately, so contention could extend the wait without limit.
- `internal/research/ratelimit/tracker.go`: `Usage` now delegates to a new unexported `usageOfDay`, which reads the day once and returns it together with the counts. The error for a malformed stored failure time names the provider id (quoted).
- `internal/research/ratelimit/usage.go`: `Report.Day` is taken from `usageOfDay`, so it is the day of the listed counts even when the clock crosses midnight UTC between reads.
- `internal/research/ratelimit/command.go`: the `usage --json` output is passed through `escapeControl`, which rewrites DEL and C1 controls (U+007F, U+0080..U+009F) as `\u` escapes; the JSON stays valid and decodes to the same values. C0 controls and U+2028/U+2029 were already escaped by the encoder.
- No dependencies added; tests, `go.mod`, `router/**` and `testutil/**` unchanged.
