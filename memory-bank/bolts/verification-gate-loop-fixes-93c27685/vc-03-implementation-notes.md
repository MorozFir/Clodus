---
stage: implement
bolt: verification-gate-loop-fixes-93c27685
created: 2026-11-02T22:10:00Z
---

# Implementation Notes - verification-gate (loop fixes)

## Summary

A pure advance rule (`extensionStalled`) recognises a stalled `extending-tests`: no lock pending, no unconsumed
test-wrong amendment, and no OPEN finding left in the extension work. `phase --set reporting` performs the new
`extending-tests -> reporting` transition only in that state. A plain `resume` whose resume phase is a stalled
extension goes to `reporting`. `status`, `phase`, `resume` and `red --findings` report the advance command as `next`.
A new `aidlc-gate stub-files` command replaces `config.stub_files` of the snapshot before red. When the coverage step
fails, it now records a reason, and it records the failing tests whenever the full bounded command output names them.

## Files Changed

- [x] `integrations/specsmd/src/gate/loop/advance.ts` - stub replaced. It contains the advance command text, the OPEN
  extension work, the list of holds that keep the extension in place, the stall record, and a reader that loads the
  ledger and conflicts only in `extending-tests`. In the single review round (fix pass), the extension work is the
  OPEN findings of the latest fix pass selection of the current round. In a legacy snapshot, it is the load-bearing and
  repro-required sets of `workSets`, widened by every stored `selected_for_fix` entry.
- [x] `integrations/specsmd/src/gate/loop/phases.ts` - the phase table gains `extending-tests -> reporting`, owned by
  `phase`. `nextCommand` takes an optional stall record and returns its command in `extending-tests`. Without a stall
  record its output is unchanged.
- [x] `integrations/specsmd/src/gate/loop/commands-lifecycle.ts`:
  - `runStatus` computes the stall. It reports the stall's command as `next`, adds `advanceable` (reason and command)
    to the result and adds a text line.
  - `runPhase` reports the stall command as `next` when the bolt is already in the target phase.
  - `runPhase` from `extending-tests` to `reporting` checks the stall and records its reason as the history detail. If
    the extension is not stalled, it refuses with exit 2, names the holds (the open finding ids, a pending lock, a
    pending amendment) and writes nothing.
- [x] `integrations/specsmd/src/gate/loop/commands-control.ts`:
  - A plain `resume` with `escalation.resume_phase` `extending-tests` checks the stall on the resumed state. When the
    extension is stalled, the bolt moves to `reporting`. The history detail is "approved by <name>; <reason>, advanced
    to reporting".
  - `resume --extra-round` of a legacy snapshot reports the stall command as `next` when the granted extension has no
    work.
- [x] `integrations/specsmd/src/gate/loop/commands-gates.ts` - in a stalled extension, `red --findings` does not run
  the red gate and counts no attempt. It returns exit 2 with `next` set to the advance command and `run: false`, and it
  writes nothing.
- [x] `integrations/specsmd/src/gate/loop/commands-stub-files.ts` - stub replaced by the `stub-files` handler:
  - Entries are parsed, trimmed, checked and deduplicated with order kept.
  - The command is allowed in `planning`, and in `test-authoring` while `last_red` is null. Every other case is refused
    with exit 2, naming the phase (and the red report for `test-authoring` after red).
  - Successful changes go to the snapshot under the state lock, with history event `stub-files` (detail
    `<before> -> <after>`).
- [x] `integrations/specsmd/src/gate/loop/gate-cli.ts` - registers `stub-files` with a required `--files` option.
- [x] `integrations/specsmd/src/gate/tests/failing-tests.ts` - stub replaced by `parseFailingTests`. It reads vitest
  `FAIL <file> > <path>` lines (optional `|project|` prefix) and Go `--- FAIL: <name>` lines. Go names take the package
  of the next `FAIL <package>` line, or an empty file when no such line follows. Pairs are deduplicated in output order.
- [x] `integrations/specsmd/src/gate/tests/run-step.ts` - `StepRun` gains `output`: stderr then stdout, cut to the
  last 1 MiB of characters (`MAX_OUTPUT_CHARS`). This applies to normal exits, timeouts and other exec errors.
  `outputTail` is unchanged.
- [x] `integrations/specsmd/src/gate/tests/green.ts` - when the coverage step has no coverage data, its detail keeps
  `timed_out` and `output_tail` and adds `reason`:
  - `timed out` on a timeout.
  - `tests failed` with `failing_tests` when the exit is non-zero and the full output names failing tests (at most 50,
    with `failing_tests_omitted` counting the rest).
  - `coverage command exited with status <n>` for any other non-zero exit.
  - `no coverage data` when the exit is zero but no data file was produced.

## Decisions

- **Stall check location**: the rule is pure and reads state, ledger and conflicts. Commands load the ledger and
  conflicts only in `extending-tests`, so other phases do no extra reads. `nextCommand` takes the stall record as an
  input, so `phases.ts` does no I/O. Making `reply` asynchronous was the alternative and was not chosen.
- **`red --findings` in a stalled extension**: the gate is not run. Running it would fail on "lists no finding-linked
  tests", count a red attempt and could escalate on an exhausted budget, all without any work to do. The refusal is
  returned as a reply rather than thrown, so `next` stays in the JSON result. Its exit code is 2 (usage), the same as
  other "not applicable in this state" refusals.
- **Resume target**: only a plain `resume` whose resume phase is `extending-tests` is redirected. Any other resume
  phase, or an extension that still has work, resumes as before.
- **Stub entry validation**: control characters (C0, DEL, C1), absolute prefixes (`/`, `\`, drive letter), `..`
  segments, empty segments and `.` segments are refused. Each refusal names the entry as a JSON string, so control
  characters are escaped in the output. A blank `--files` value gives an empty list. An empty item inside a non-blank
  list is refused.
- **Unchanged amend**: an amend to the list already in the snapshot returns `changed: false`, writes nothing and logs
  nothing.
- **Failing-test parsing bounds**: lines longer than 4096 characters and lines without `FAIL` are skipped before any
  pattern runs. The patterns are anchored and use no nested quantifiers, and terminal color sequences are removed
  first. The green report names at most 50 failing tests.
- **Exit status missing without timeout** (exec error other than timeout or spawn failure): the reason is `coverage
  command did not report an exit status`. The four reasons in the plan do not cover this case.

## Deviations

- The plan lists four coverage reasons. A fifth reason covers the case with no exit status and no timeout (see
  Decisions); it is reached only when the command runner fails for a reason other than a timeout or a spawn failure.
- `failing_tests_omitted` is a detail key that the plan does not name. It is present only when more than 50 failing
  tests are parsed.
- Formatting: `prettier --write` and `npm run format:check` are outside the permission profile of this bolt and were
  not run. Lines were wrapped by hand to the prettier style, and `eslint` reports no warnings. A `format:check` run
  before integration is still needed.

## Conflicts Raised

None

## Green Gate

- Last green report: not run in this phase (the orchestrator runs `aidlc-gate green`)
- Attempts in this round: 0

## Dependencies Added

None

## Developer Notes

- The hook does not list `stub-files` as human-only. The plan describes it as a plain gate command, refused after red,
  because declared stubs widen the writable set in `test-authoring`.
- `bolt.md` `verification.stub_files` is not rewritten by the amend. Only the snapshot in `state.json` changes, and
  that is what the hook reads.
