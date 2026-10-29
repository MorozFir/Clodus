---
stage: report
bolt: human-interface-autonomy-44ef99e2
created: 2026-10-20T13:12:16Z
---

# Verification Report - human-interface

Written from the output of `aidlc-gate report --bolt human-interface-autonomy-44ef99e2 --json`. Gate values are quoted as reported; the detailed finding list is in `review-findings.md`, rendered by the gate.

## Summary

- **Bolt**: human-interface-autonomy-44ef99e2
- **Base commit**: 45337f11eda9ad6883c08e1daa1cbf100577d792
- **Reviewed tree**: 7d251b48e9624a78b112e5afe5348e89b094e10b (green-3-1)
- **Rounds**: 4 (extra rounds granted: 3; limits max_rounds 4, max_extra_rounds 3, effective 7)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 7 FIXED, 4 REFUTED, 23 ACCEPTED (total 34; by severity: critical 0, high 3, medium 15, low 16, info 0)

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 17 new | 1 | escalate | decision-needed |
| 2 | ok | ok | ok | 5 new | 1 | escalate | no-progress |
| 3 | ok | ok | ok | 7 new | 1 | escalate | decision-needed |
| 4 | ok | ok | ok | 5 new | 0 | done | clean |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass; mode planned | `verification/gates/red-0-1.json` |
| green | 0 | 1 | 3 | fail; gate condition not met; lock epoch 3 | `verification/gates/green-0-1.json` |
| green | 0 | 2 | 3 | fail; failing: built hook through the launcher > answers within the latency budget of design 6.5 (p95 < 3; lock epoch 3 | `verification/gates/green-0-2.json` |
| green | 0 | 3 | 3 | fail; failing: discover command > any candidate id is rejected exactly when it fails the id pattern (prop; lock epoch 3 | `verification/gates/green-0-3.json` |
| green | 0 | 4 | 0 | pass; changed lines 0.8375; lock epoch 3 | `verification/gates/green-0-4.json` |
| red | 1 | 1 | 0 | pass; mode findings | `verification/gates/red-1-1.json` |
| green | 1 | 1 | 0 | pass; changed lines 0.852; lock epoch 4 | `verification/gates/green-1-1.json` |
| red | 2 | 1 | 0 | pass; mode findings | `verification/gates/red-2-1.json` |
| green | 2 | 1 | 0 | pass; changed lines 0.8748; lock epoch 5 | `verification/gates/green-2-1.json` |
| red | 3 | 1 | 0 | pass; mode findings | `verification/gates/red-3-1.json` |
| green | 3 | 1 | 0 | pass; changed lines 0.8769; lock epoch 6 | `verification/gates/green-3-1.json` |

- Changed-line coverage: 0.8769 (threshold 0.8); changed-branch coverage: 0.8255 (threshold 0.75) - green-3-1
- Stability runs: 3 (memory-bank/verification.yaml `stability_runs: 3`), step pass; flaky tests: none
- Mutation (advisory): not run (step skipped; no tool configured)
- Round 0 green attempts 1 to 3 failed on tests outside the bolt code (`test/e2e/*` timeouts in the coverage step, the `hook-spawn.test.ts` latency bound, the `src/models/cli/discover.test.ts` property test), each passing in isolation, while full test runs of other bolts ran without the shared flock at load average 20 to 27; after a coordinator-approved `resume` (no code change) attempt 4 passed (vc-03 "Run observations").
- Tamper check of green-3-1: ok; signals: 6869 `special-casing` literal signals, the most frequent literals being `node:fs` (687), `node:path` (606), `string` (320), `decide` (234) and `--bolt` (207), i.e. import specifiers and shared command words of tests and production files

## Findings by Status

### OPEN

None

### FIXED

- `f-0711154ccedf` (medium) Run-time program after a launcher flag (stdbuf -oL "$G") passes the worker guard - fixed in round 3; repro tests (bash-rules-autonomy-findings-r2.test.ts): `f-0711154ccedf literal programs after launcher options stay allowed for a worker`; `f-0711154ccedf worker guard denies a run-time program word after a launcher option that takes no value`
- `f-2c8f42812353` (medium) time -p / command -p / exec -a before aidlc-gate hide the gate command from the worker guard - fixed in round 3; repro tests (bash-rules-autonomy-findings-r2.test.ts): `f-2c8f42812353 worker guard denies gate commands after time, command or exec with options`
- `f-62b76faab0fa` (medium) Orca worker denied plain aidlc-gate lock when an argument contains 'upstream' or '$' - fixed in round 2; repro tests (bash-rules-autonomy-findings.test.ts): `f-62b76faab0fa an Orca worker may run plain aidlc-gate lock when the bolt id contains upstream`
- `f-7cb8a7899bef` (high) Run-time program word is judged by literal arguments; split or brace-expanded words carry a human-only gate command - fixed in round 3; repro tests (bash-rules-autonomy-findings-r2.test.ts): `f-7cb8a7899bef worker guard denies aidlc-gate and aidlc-run invocations with an expansion in their arguments`; `f-7cb8a7899bef worker guard denies any simple command whose program word is not literal text and any eval`; `f-7cb8a7899bef worker guard denies human-only gate commands split across words or built by eval, command substitution or brace expansion`
- `f-89a410cbffac` (medium) Worker aidlc-run ask denied when quoted question text holds [ ] { } or $ - fixed in round 4; repro tests (bash-rules-autonomy-findings-r3.test.ts): `f-89a410cbffac a literal non-human-only gate command of a worker with quoted values holding brackets, braces, globs or single-quoted $ stays allowed`; `f-89a410cbffac a worker may ask with single- or double-quoted text holding brackets, braces or glob characters`; `f-89a410cbffac a worker may ask with single-quoted text holding $ expansions, command substitutions and backticks`
- `f-e3c0b9a055c1` (medium) Worker test commands with a glob after npx/timeout denied as human decisions - fixed in round 3; repro tests (bash-rules-autonomy-findings-r2.test.ts): `f-e3c0b9a055c1 a test run filtered by autonomy next to aidlc-run autonomy get is allowed for every caller`; `f-e3c0b9a055c1 test runs with glob arguments and human-only-looking filters stay allowed for a worker`
- `f-f3e20a34969a` (high) Worker guard misses gate commands whose program word is not literal text - fixed in round 2; repro tests (bash-rules-autonomy-findings.test.ts): `f-f3e20a34969a raise guard denies aidlc-run autonomy set whose program word is built at run time for every caller`; `f-f3e20a34969a worker guard denies human-only gate commands whose program word is built at run time`

### REFUTED

- `f-196c41105fe3` Budget exception checks only the exhausted state; earlier raises are unbounded - independent: refute; grounds: not-required-by-spec
- `f-4b68a21c0e0b` Raise guard covers only the CLI; level files are writable directly - independent: refute; grounds: not-required-by-spec
- `f-5131c0fcaa4d` Decision line stays in events.jsonl when checkpoint --reject fails afterwards - independent: refute; grounds: not-required-by-spec
- `f-b0fedb6aba7e` A second list of the seven human-decision commands lives in rules.ts - independent: refute; grounds: not-required-by-spec

### ACCEPTED

- `f-03d51c139a11` (medium) Marks of a launcher command string ignore the expansion of its enclosing double quotes; an outer substitution in an inner single-quoted gate argument passes the worker guard - deferred; rationale: Launcher command strings with outer double-quote expansion need deliberate obfuscation; closed by gate-level refusal.; follow-up: bolt-execution-runner-44ef99e2: refuse human-only gate and run commands inside the gate when the worker role is set, covering every shell form the Bash guard cannot read. Covers launcher command strings.; approved by Egor Morozov (decided by human, round 4)
- `f-053229972d4e` (low, advisory) Literal case, array and regex syntax denied to workers as run-time programs - accepted; rationale: Documented fail-closed limit: case branches, arrays and regex groups that leave a non-literal word in program position are denied to workers; workers can use other forms.; approved by Egor Morozov (decided by human, round 3)
- `f-11214ba1099d` (medium) xargs long option with a separate value hides the program from both guards - deferred; rationale: A literal gate command behind xargs long options is a shell form the Bash guard does not parse; gate-level refusal under the worker role covers any shell form.; follow-up: bolt-execution-runner-44ef99e2: refuse human-only gate and run commands inside the gate when the worker role is set; covers xargs long-option forms.; approved by Egor Morozov (decided by human, round 3)
- `f-364a7f1e6392` (low, advisory) After an earlier substitution or a mid-word #, quoted ? in literal gate and run arguments is denied, stricter than the round 2 rule the notes promise - accepted; rationale: Advisory fail-closed over-denial of the worker guard; documented limit.; approved by Egor Morozov (decided by human, round 4)
- `f-42ff26b7e693` (medium) coproc and trap run a literal gate command that the worker guard never reads - deferred; rationale: Commands run through coproc and trap are shell forms the Bash guard does not read; gate-level refusal under the worker role covers any shell form.; follow-up: bolt-execution-runner-44ef99e2: refuse human-only gate and run commands inside the gate when the worker role is set; covers coproc and trap forms.; approved by Egor Morozov (decided by human, round 3)
- `f-5b9405d5d97b` (medium, advisory, not-reproduced) Raise guard is tested only from level assisted to autonomous - accepted; rationale: Not reproduced; the regression property test stays in the suite.; approved by Egor Morozov (decided by human, round 4)
- `f-5d616fa13e31` (low) set --intent on an intent without an autonomy key (insert path) is untested - accepted; rationale: Low: the insert path of set --intent is a minor test gap; documented limit.; approved by Egor Morozov (decided by human, round 4)
- `f-638f7d3b23d8` (medium) resume --extra-round may be declared procedural, letting the coordinator raise the budget at assisted - deferred; rationale: CP3 decision 3 is binding; needs-decision findings cannot be selected for a fix round in this bolt; follow-up: bolt-execution-runner-44ef99e2: budget raises (aidlc-gate budget, aidlc-gate resume --extra-round) may be decided by the coordinator only at level autonomous; at assisted and supervised they are human decisions and can never be declared procedural (decide-allowed exit 3, gate exit 2); approved by Egor Morozov (decided by coordinator, round 1)
- `f-6f53c0ef247d` (medium) decide-allowed skips the budget exception when the bolt state is not under its root - deferred; rationale: gate re-check in the bolt work tree still refuses the raise, so no wrong decision record is written; the runner defines the root passed to decide-allowed; follow-up: bolt-execution-runner-44ef99e2: decide-allowed fails closed to human when --bolt is named and its verification/state.json is unreadable; approved by Egor Morozov (decided by coordinator, round 1)
- `f-728898036bd6` (low, advisory) Script-file and stdin shell checks look only at the first word; launchers skip them - accepted; rationale: Advisory fail-closed over-denial of the worker guard; documented limit.; approved by Egor Morozov (decided by human, round 4)
- `f-819e6ee46a49` (low) decide-allowed does not classify launcher forms that the hook guard treats as human-only - deferred; rationale: decide-allowed classification of launcher forms aligns with gate-level refusal under the worker role.; follow-up: bolt-execution-runner-44ef99e2: classify launcher forms in decide-allowed the same way as the hook guard.; approved by Egor Morozov (decided by human, round 4)
- `f-95baaf8026c4` (low, advisory) Array element assignment and command -v operand judged as worker program words - accepted; rationale: Advisory fail-closed over-denial of the worker guard; documented limit.; approved by Egor Morozov (decided by human, round 4)
- `f-a0cd753dd6b2` (low) Legacy status output is checked only for exit 0, not for human/unknown records - accepted; rationale: Low: legacy status output checked only for exit 0; documented limit.; approved by Egor Morozov (decided by human, round 4)
- `f-a79e2c3ac01f` (low, advisory) Unquoted criterion id with # drops quote marks for the rest of a worker line - accepted; rationale: Advisory fail-closed over-denial of the worker guard; documented limit.; approved by Egor Morozov (decided by human, round 4)
- `f-ae5e8e379c33` (low) Catch-all that swallows any parse error inside withAutonomyKey - accepted; rationale: Low: catch-all around the withAutonomyKey parse; documented limit.; approved by Egor Morozov (decided by human, round 4)
- `f-bbb655ff5744` (medium, advisory, not-reproduced) No property for 'never falls back silently' over invalid level values - accepted; rationale: Not reproduced; the regression property test stays in the suite.; approved by Egor Morozov (decided by human, round 4)
- `f-be8eb5d37d4d` (high) Worker guard parses bash, but the Bash tool runs zsh, where a parenthesized group is a glob - deferred; rationale: zsh pattern forms need deliberate obfuscation and a planted file; the Bash-line guard is not the place to close parser differences.; follow-up: bolt-execution-runner-44ef99e2: refuse human-only gate and run commands inside the gate when the worker role is set, covering every shell form the Bash guard cannot read. Covers zsh patterns in gate arguments.; approved by Egor Morozov (decided by human, round 4)
- `f-c5ef7a178ebb` (low) autonomy-change line written before requirements.md; failed write leaves a false change - accepted; rationale: Low: write order of the autonomy-change line versus requirements.md; documented limit.; approved by Egor Morozov (decided by human, round 4)
- `f-c8d615632162` (low, advisory) After an unknown launcher option, the program's glob argument is taken for a program - accepted; rationale: Advisory fail-closed over-denial of the worker guard; documented limit.; approved by Egor Morozov (decided by human, round 4)
- `f-ece85859884b` (medium) Gate takes the autonomy level from worker-writable work tree content - deferred; rationale: Reading the autonomy level from a source workers cannot write belongs to the execution runner.; follow-up: bolt-execution-runner-44ef99e2: read the autonomy level from a source a worker cannot write (topic worktree or coordinator-held state).; approved by Egor Morozov (decided by human, round 4)
- `f-f3cd15543e6f` (low) Notes say a missing topic_worktree exits 5; the code falls back to the bolt work tree - accepted; rationale: Low: notes versus code on a missing topic_worktree; documented limit.; approved by Egor Morozov (decided by human, round 4)
- `f-fac8eb31064e` (medium) Quote marks of the local line applied to ssh remote-command words that a second shell re-parses - deferred; rationale: ssh remote-command words are parsed again by the remote shell; closed by gate-level refusal.; follow-up: bolt-execution-runner-44ef99e2: refuse human-only gate and run commands inside the gate when the worker role is set, covering every shell form the Bash guard cannot read. Covers ssh remote commands.; approved by Egor Morozov (decided by human, round 4)
- `f-fc28115d103a` (medium) Worker shells that read their script from input fail closed only on lines naming the tools - deferred; rationale: A script piped into a shell interpreter is not visible to a command-line guard; closing it needs gate-level refusal under the worker role, which is out of scope of this bolt.; follow-up: bolt-execution-runner-44ef99e2: refuse human-only gate and run commands inside the gate when the worker role is set, covering commands piped into a shell and other bypasses of the Bash guard.; approved by Egor Morozov (decided by human, round 2)

### Pre-existing

None

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | acceptance tests of vc-02-test-plan.md | CP-B Egor Morozov (2026-10-19T19:02:23Z) |
| 2 | amendment | c-fd29d0ae2a73 | `commands-checkpoint-reject.test.ts` | Egor Morozov |
| 3 | amendment | c-20d9a304f86c | `commands-checkpoint-reject.test.ts` | Egor Morozov |
| 4 | extension | f-5b9405d5d97b, f-62b76faab0fa, f-bbb655ff5744, f-f3e20a34969a | `autonomy-level-invalid.test.ts`, `bash-rules-autonomy-findings.test.ts` | gate (red --findings) |
| 5 | extension | f-0711154ccedf, f-2c8f42812353, f-7cb8a7899bef, f-e3c0b9a055c1 | `bash-rules-autonomy-findings-r2.test.ts` | gate (red --findings) |
| 6 | extension | f-89a410cbffac | `bash-rules-autonomy-findings-r3.test.ts` | gate (red --findings) |

Lock at completion: epoch 6, 485 test files. Conflicts: `c-fd29d0ae2a73` (decision-record#AC-4) resolved as test-wrong; `c-20d9a304f86c` (decision-record#AC-7) resolved as test-wrong.

## Residual Risks

- Worker Bash guard (`src/hook/bash-rules.ts`) is a command-line check and cannot read every shell form. Deferred to `bolt-execution-runner-44ef99e2` (gate-level refusal of human-only commands under `AIDLC_ROLE=worker`): scripts piped into a shell (`f-fc28115d103a`), `xargs` long options (`f-11214ba1099d`), `coproc` and `trap` (`f-42ff26b7e693`), zsh patterns in gate arguments (`f-be8eb5d37d4d`), launcher command strings with outer double-quote expansion (`f-03d51c139a11`) and ssh remote commands (`f-fac8eb31064e`). Bypasses needing deliberate obfuscation are documented limits by human decision.
- The gate reads the autonomy level from work tree content a worker can write (`f-ece85859884b`); deferred to `bolt-execution-runner-44ef99e2`.
- `decide-allowed` does not classify the launcher forms the hook treats as human-only (`f-819e6ee46a49`) and skips the budget exception when the bolt state is not under its root (`f-6f53c0ef247d`); `resume --extra-round` may be declared procedural, letting the coordinator raise the budget at assisted (`f-638f7d3b23d8`, CP3 decision 3): deferred to `bolt-execution-runner-44ef99e2`.
- Fail-closed over-denials of ordinary worker commands are accepted limits: `case` default branches, arrays and regex groups (`f-053229972d4e`), `?` after an earlier substitution or a mid-word `#` (`f-364a7f1e6392`, `f-a79e2c3ac01f`), array element assignment and `command -v` operands (`f-95baaf8026c4`), globs after unknown launcher options (`f-c8d615632162`), plus the limits listed in vc-03 (backslash escapes, top-level `bash -c` strings).
- Read-only review roles may run a literal `eval` without expansions and `"$CLAUDE_PROJECT_DIR"` is a known launcher prefix (implementer deviations confirmed by the human in round 3).

## Manual Criteria

- `decision-record#AC-5`: the answered line of a question carrying the same decided_by, level, rule and approver is written by aidlc-run answer in bolt human-interface-questions-44ef99e2 (interpretation 10); tested there, checked at CP-C of that bolt. Result: not checkable in this bolt; verified at CP-C of `human-interface-questions-44ef99e2`.
- `worker-human-only-guard#EC-6`: unchanged path rules for a Write to a gate state file are covered by the existing path-rules.test.ts; a new test would pass at red; checked at CP-C by reviewing that pre-tool-use.ts keeps the write branch unchanged. Result: checked by diff review of `base_commit..HEAD`: `src/hook/path-rules.ts` is unchanged; in `src/hook/pre-tool-use.ts` the write branch is unchanged (the `caller` construction moved before the work tree lookup, and a Write outside a work tree is still allowed).

## Human Decisions

34 decision records in the gate state (kinds: checkpoint, disposition); coordinator decisions: {"disposition": 3}. Checkpoints: CP-A plan Egor Morozov (2026-10-19T18:38:14Z), CP-B tests Egor Morozov (2026-10-19T19:02:23Z), CP-C report pending. Budget raises: 2026-10-20T10:06:21Z Egor Morozov extra 1->2; 2026-10-20T11:48:49Z Egor Morozov extra 2->3.

## CP-C Options

Present these options to the human; completion runs only after option 1.

1 - **Approve**: record `aidlc-gate checkpoint --bolt human-interface-autonomy-44ef99e2 --name report --approved-by <human>`, then run
    `aidlc-gate complete-check --bolt human-interface-autonomy-44ef99e2` and `node .specsmd/aidlc/scripts/bolt-complete.cjs human-interface-autonomy-44ef99e2`
2 - **Fix now**: grant one extra round with `aidlc-gate budget` and `aidlc-gate resume --bolt human-interface-autonomy-44ef99e2 --extra-round --fix <f-ids> --approved-by <human>`
3 - **Accept**: `aidlc-gate finding accept --bolt human-interface-autonomy-44ef99e2 --finding <f-id> --kind accepted --rationale <text> --approved-by <human>`
4 - **Defer**: `aidlc-gate finding accept --bolt human-interface-autonomy-44ef99e2 --finding <f-id> --kind deferred --follow-up <text> --rationale <text> --approved-by <human>`
