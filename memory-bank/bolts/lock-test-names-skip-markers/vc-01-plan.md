---
stage: plan
bolt: lock-test-names-skip-markers
created: 2026-10-11T14:40:00Z
---

# Plan - lock-test-names

## Objective

Close the five findings deferred by bolt lock-test-names-unreported-signal (story conditional-skip-lock-markers, FR-4,
FR-5): conditional skips (`skipIf`/`runIf`) count as skip markers, a runner-listed file whose tests are all
conditionally skipped keeps its runner source, the static scanner bounds suite bodies with regex literals lexed, and the
lock warning test compares text and JSON warnings message by message.

## Criteria

### conditional-skip-lock-markers

- `conditional-skip-lock-markers#AC-1`: **Given** a locked plain `it("x")` rewritten as `it.skipIf(true)("x")` (or `test.runIf(false)("x")`, `describe.skipIf(...)`), **When** the additive check runs, **Then** it reports a skip-marker violation for that test (f-5126f70f5e5e)
- `conditional-skip-lock-markers#AC-2`: **Given** a test that uses `skipIf`/`runIf` in both the locked and the current epoch, **When** the additive check runs, **Then** no violation is reported
- `conditional-skip-lock-markers#AC-3`: **Given** a runner-listed changed file whose tests are all conditionally skipped (the runner lists none), **When** the lock is extended, **Then** the file keeps `names_source: runner` and is not refused as a runner-to-scan change (f-68d382be2b5a)
- `conditional-skip-lock-markers#AC-4`: **Given** a `describe`/`describe.each` body that contains a regex literal with `)` or `(`, **When** the static scanner reads the file, **Then** later tests keep the full suite prefix and the ancestor suite is not dropped (f-b4925ff79b7f, f-119f64afa7d6)
- `conditional-skip-lock-markers#AC-5`: **Given** the lock command prints text warnings, **When** the tests compare them with the JSON warnings, **Then** they compare message by message, not by count (f-a47582b08ad0)
- `conditional-skip-lock-markers#EC-1`: Division operator `a / b` inside a suite body -> not taken for a regex literal; bound unchanged
- `conditional-skip-lock-markers#EC-2`: `skipIf` added to a test that was already `skip` -> no new violation beyond the existing skip marker

Interpretation of EC-2 (recorded for the test author and the verifiers): a locked `it.skip("x")` rewritten as
`it.skipIf(cond)("x")` keeps one skip marker, so the additive check reports no violation; the skip marker of the
earlier epoch stays the only one counted.

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts` (profile default)
- `test_globs`: profile defaults (`integrations/specsmd/**/*.test.ts`, `integrations/specsmd/testdata/**`,
  `integrations/specsmd/**/test-helpers.*`, `integrations/specsmd/test/**`, `integrations/specsmd/vitest.config.*`)
- `stub_files`: none (no new production module; the tests use existing exports of `config.ts`, `lock.ts` and
  `test-scan.ts`)
- Production files changed in stage 3 (owned paths of `bolt.md`):
  - `src/gate/tests/config.ts` (`DEFAULT_SKIP_PATTERNS`)
  - `src/gate/tests/lock.ts` (`snapshotTestFiles`, `additiveViolations`; not the go branch, owned by bolt
    lock-test-names-go-subtests)
  - `src/gate/tests/test-scan.ts` (`lex`, `jsTests` bounds)
- Test file changed in stage 2: `src/gate/loop/lock-command-warnings.test.ts` (AC-5)

### Public interfaces (contract for the test author and the implementer)

1. `config.ts`: the default `skip_patterns` (a profile without `skip_patterns`) are
   `["t.Skip", ".skip(", ".only(", ".todo(", "xit(", ".skipIf(", ".runIf("]`. A profile that sets `skip_patterns`
   replaces the defaults as today, so a project can extend the list by writing the defaults plus its own patterns.
   The defaults are resolved at `aidlc-gate init` and snapshotted, so bolts already running keep their counts.
2. `lock.ts` `additiveViolations`: unchanged rules; with the new defaults `skip markers increased from <n> to <m>` is
   reported for a test rewritten to `skipIf`/`runIf` (AC-1). The removal exemption of conditionally skipped names
   stays, so the violation is the skip-marker one, not a "test removed" one.
3. `lock.ts` `snapshotTestFiles`: when the runner listing succeeded and a scanned file is absent from it, the file is
   recorded with `names_source: runner`, `tests: []` and `unresolved_titles: 0` if the static scan finds at least one
   test and every scanned test name is conditionally skipped (`conditionalTestNames`). Any other file absent from the
   listing is recorded from the static scan as today.
4. `test-scan.ts`: the lexer recognises regex literals (a `/` that does not start a comment, where the previous
   significant character is none, one of `( , = : [ ! & | ? { } ; + - * % < > ~ ^` or the previous word is one of
   `return typeof case do else in of new delete void throw instanceof yield await`; the body ends at an unescaped `/`
   outside a character class `[...]`, followed by flags; a line break ends the attempt and the `/` stays an operator).
   Regex contents are blanked in a structural view used for the call, argument and body bounds (`closeParen`,
   `argumentEnd`, `bodyRange`, the callback search) of `jsTests`. Test heads, assertion counts, skip marker counts,
   catch-all counts and extracted literals keep today's view, so counts of existing locked files do not change.
   Division (`a / b`, `x) / 2`, `n / m / k`) is not a regex (EC-1).
5. `lock-command-warnings.test.ts`: the text lines `warning: <message>` are compared with the JSON `warnings` array
   message by message (same order and text).

## Planned Traceability

Test files (new, owned by the test author):

- `integrations/specsmd/src/gate/tests/lock-skip-markers.test.ts` (AC-1, AC-2, AC-3, EC-2; `createLock` with a fake
  list command as in `lock-carried-conditional.test.ts`; the profile's `skip_patterns` come from the default
  resolution of `parseVerificationConfig`/`resolveEffectiveConfig` of a profile without `skip_patterns`, not from
  `makeProfile`, whose patterns are fixed)
- `integrations/specsmd/src/gate/tests/test-scan-regex.test.ts` (AC-4, EC-1)
- `integrations/specsmd/src/gate/loop/lock-command-warnings.test.ts` (AC-5, amended)

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `conditional-skip-lock-markers#AC-1` | lock-skip-markers.test.ts :: `it.skipIf(true)`, `test.runIf(false)` and `describe.skipIf` rewrites are skip-marker violations; default skip patterns contain `.skipIf(` and `.runIf(`; a project override replaces them | |
| `conditional-skip-lock-markers#AC-2` | lock-skip-markers.test.ts :: skipIf/runIf in both epochs is accepted | |
| `conditional-skip-lock-markers#AC-3` | lock-skip-markers.test.ts :: an all-conditional file absent from the runner list keeps names_source runner and the lock is accepted | |
| `conditional-skip-lock-markers#AC-4` | test-scan-regex.test.ts :: regex literals with `)` / `(` in describe and describe.each bodies keep the suite prefix; counts of a file with an assertion pattern inside a regex are unchanged | |
| `conditional-skip-lock-markers#AC-5` | manual | test-only change: the production behaviour already holds, so no test can fail before implementation; checked by review of the amended test |
| `conditional-skip-lock-markers#EC-1` | test-scan-regex.test.ts :: division inside a suite body does not change the bound | |
| `conditional-skip-lock-markers#EC-2` | lock-skip-markers.test.ts :: `it.skip` rewritten as `it.skipIf` adds no violation and records one skip marker | see note |

Note on EC-2: with today's defaults `it.skip("x")` -> `it.skipIf(c)("x")` lowers the count from 1 to 0 and passes; the
test can fail before implementation only if it also asserts the recorded `skip_markers` of the new epoch (1). The
test author asserts that value so the test fails for an accepted reason.

The test author sets the final titles; test ids follow `<repo-relative file>::<titles joined with " > ">`.

## Properties

- `conditional-skip-lock-markers#EC-1`: For any suite body made of tests and division expressions `a / b` (no regex
  literal), the scanned names SHALL equal the names of the same body without the division expressions. Property tests
  start with a plain example check before `fc.assert`.

## Security Surface

- Entry points: `aidlc-gate lock` (CLI), test file contents read by the static scanner, the list command output.
- Trust boundaries: test files and runner output are repository content and untrusted data.
- Sinks: the additive check of the lock, the integrity control of the oracle. AC-1 closes a fail-open path (a locked
  test disabled through `skipIf`); AC-3 must not open a new one: a file absent from the runner list keeps
  `names_source: runner` only when every scanned test is conditionally skipped, so the skip-marker and assertion
  checks still apply to it.
- Residual risk: skip patterns are literal substrings; `it.skipIf (` with a space before `(` is not counted (formatted
  code never contains it).

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `profile` | `ts` | explicit; the default profile |
| `stub_files` | `[]` | no new production module |

## Prior Decisions

- `memory-bank/standards/decision-index.md`: none for this bolt.
- Gate pitfalls (bolts lock-test-names-runner-list, lock-test-names-unreported-signal): compare locked ids of changed
  test files with `npx vitest list --json` before `green`; prefer literal titles; `conflict` only in phase
  `implementing`.

## Approved Deviations

- Owned path correction: `bolt.md` named `src/gate/config.ts`; the skip patterns live in `src/gate/tests/config.ts`.

## Checkpoint Decisions

- CP-A: approved by Egor Morozov (delegated full-automation policy, recommended option "Approve").
- CP-B: approved by Egor Morozov (delegated policy, recommended option "Approve the oracle"); red-0-1 exit 0, 13 of 13
  planned tests class `assertion`, accepted; lock epoch 1 (189 files, 111 runner, 78 scan).
- Conflict c-148602de1766 (implementing, round 0): locked `config.test.ts` pinned the previous default skip list;
  resolved `test-wrong` by Egor Morozov (delegated policy: direct consequence of AC-1 and the approved plan); lock
  epoch 2 (amendment).
- Green attempts: green-0-1 and green-0-2 failed on load-induced coverage/timing failures; the last attempt ran on an
  idle machine by decision of Egor Morozov through the coordinator; green-0-3 exit 0.
- Round 1 decide `done` (clean, no load-bearing finding). Extra round 1 granted by Egor Morozov (delegated policy:
  prefer fixing over deferring) to fix:
  - f-9e40de56ce73 / f-b5fef4ae318d: skip patterns are matched on a compact view of the code, so whitespace or a
    comment before `(` or around `.` does not hide `.skipIf(` / `.runIf(` (or any other skip pattern).
  - f-89dbcccab566: an all-conditional file absent from the runner list is recorded as `runner` only when the previous
    epoch did not lock it as `scan`; a scan-locked file stays `scan`, so its names are still compared.
  - f-2e79b9c58157: division test that fails when a `/` after an operand is taken for a regex.
  - f-30af7c3ef78d: test that a mixed plain/conditional file absent from the runner list stays `scan`.
  - f-d608fb54c989: boolean names with is/has prefixes; f-425d5c2abd52: implementation notes corrected.
  - To be deferred at CP-C: f-1cf8b0bc692b (fail-closed: refused with an amendment path), f-b2f61e539d53 (moving a
    marker between tests keeps the count; per-test skip tracking is a separate change).
- Round 2 escalation `decision-needed` (f-ada403c4b7b2): accepted by Egor Morozov (delegated policy): fail-closed for
  running bolts, recoverable through an amendment. Medium findings f-58b495357c21, f-1cf8b0bc692b, f-b2f61e539d53 and
  lows f-a5240ebf8a6a, f-20bcab5ff5fa deferred with follow-ups (extra rounds exhausted, none load-bearing); fixed or
  not-reproduced lows accepted; decide then returned `done` (clean). Details in `vc-04-verification-report.md`.
- CP-C: approved by Egor Morozov (delegated policy, option "Approve").
