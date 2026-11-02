---
stage: test
bolt: human-interface-guards-93c27685
created: 2026-11-02T18:00:00Z
---

# Test Plan - human-interface (guards)

## Summary

22 new tests in three files, 2 of them property tests (fast-check through `assertProperty` of
`src/git/test-helpers.ts`, so the report carries `AssertionError`). Two new files,
`integrations/specsmd/src/hook/human-interface-guards.test.ts` (14 tests) and
`integrations/specsmd/src/autonomy/human-interface-guards.test.ts` (7 tests), and one added test in
`integrations/specsmd/src/run/profile.test.ts`. Tests cover only the triage rows marked `fixed` in `vc-01-plan.md`
plus the profile hand-over item. Each test checks its negative controls (coordinator caller, harmless forms, present
state) first and the repro last, so a red failure shows the controls already pass. All 22 fail today on an
assertion (`AssertionError`); none fails on build, import or timeout. No stub files (`stub_files: none`): every
change edits an existing exported function.

Existing tests changed because they encode the behaviour the hand-over item reverses (`aidlc-run finish` in the
worker allow list, story finish-refused-for-worker AC-2):

- `integrations/specsmd/src/run/profile.test.ts` - the item `"aidlc-run finish"` was removed from the list of commands
  the test `worker-permission-profile#AC-2 commands of the verification profile, ...` expects in the allow rules.
- `integrations/specsmd/src/hook/worker-profile.test.ts` - `aidlc-run finish <bolt> --outcome success` was removed from
  `commonCommands` (the fake worker expects every common command to be allowed). Both still pass today.

Decisions taken in this stage:

- f-c24c91f82eba: the parser (`src/hook/shell.ts`) keeps no quote information in `Redirect.target`. The testable form
  is the hook decision through `preToolUse` -> `checkWorkerProfile` of a bound Orca worker with `HOME` set inside the
  owned paths: a quoted `"~/y.ts"` / `'~/y.ts'` redirect target must be denied (the shell writes `<cwd>/~/y.ts`,
  outside `src/**`), while unquoted `~/y.ts` stays allowed. Both a quote-aware resolution under cwd and a fail-closed
  denial of a quoted `~` satisfy it. A second test covers the `~//` half of the finding title: `~//y.ts` resolves
  under the home directory (today it resolves to `/y.ts`).
- f-03d51c139a11: the plain `bash -c "aidlc-gate '$(echo abort)' ..."` is already denied today. The bypass is
  reproduced through launcher forms around the same string: `env bash -c`, `su -c`, `script -qc`, `sudo sh -c`,
  `timeout 5 bash -c` (all allowed for a worker today).

## Tests

- `integrations/specsmd/src/hook/human-interface-guards.test.ts` - sed label and branch commands end at `;`
  (`sedScriptProblem`, `sedReadProblem`, `readFormProblem`, hook decision of a bound worker), property over label,
  separator and write/run commands (worker-read-rule-bypasses#AC-1); quoted `~` and `~//` redirect targets, worker-marked
  Bash call without `cwd` (worker-read-rule-bypasses#AC-2); zsh group and alternation spellings of `aidlc-gate`
  (worker-read-rule-bypasses#AC-3); launcher strings with outer double-quote substitution, `xargs` long options with a
  separate value (plus property), `coproc`, `trap`, `ssh` words, shells reading their script from input
  (launcher-and-decision-guard#AC-1)
- `integrations/specsmd/src/autonomy/human-interface-guards.test.ts` - `classifyCommandLine` reads the `xargs`
  long-option, `coproc` and `trap` lines as the abort decision and never answers `none` for the `ssh`, launcher-string
  and zsh-group lines; `decide-allowed --command` of an `xargs` long-option line (launcher-and-decision-guard#AC-1);
  missing `verification/state.json` + budget raise at `autonomous` answers `human`, present state stays `coordinator`
  (launcher-and-decision-guard#AC-3)
- `integrations/specsmd/src/run/profile.test.ts` - `buildPermissionProfile` has no `aidlc-run finish` allow rule in any
  launcher form while the `ask`, toolkit, git, read, write and deny rules stay (hand-over item, tracked under
  launcher-and-decision-guard#AC-1)

## Stubs

none

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "worker-read-rule-bypasses#AC-1":
    tests:
      - "integrations/specsmd/src/hook/human-interface-guards.test.ts::worker-read-rule-bypasses#AC-1: sed labels and branches end at a semicolon > f-115e18bdad50 sedScriptProblem reports a write or run command after a label or branch and a semicolon"
      - "integrations/specsmd/src/hook/human-interface-guards.test.ts::worker-read-rule-bypasses#AC-1: sed labels and branches end at a semicolon > f-4ab36757dfee sedReadProblem and readFormProblem deny sed -n scripts that write or run after a label or branch"
      - "integrations/specsmd/src/hook/human-interface-guards.test.ts::worker-read-rule-bypasses#AC-1: sed labels and branches end at a semicolon > f-4ab36757dfee a bolt worker running sed -n with a write after a branch is denied while a printing loop is allowed"
      - "integrations/specsmd/src/hook/human-interface-guards.test.ts::worker-read-rule-bypasses#AC-1: sed labels and branches end at a semicolon > f-115e18bdad50 property: any label or branch followed by a semicolon and a write or run command is a problem"
  "worker-read-rule-bypasses#AC-2":
    tests:
      - "integrations/specsmd/src/hook/human-interface-guards.test.ts::worker-read-rule-bypasses#AC-2: quoted tilde and calls without cwd > f-c24c91f82eba a quoted ~/ redirect target is a path under the working directory, not under the home directory"
      - "integrations/specsmd/src/hook/human-interface-guards.test.ts::worker-read-rule-bypasses#AC-2: quoted tilde and calls without cwd > f-c24c91f82eba a ~// redirect target is a path under the home directory as the shell expands it"
      - "integrations/specsmd/src/hook/human-interface-guards.test.ts::worker-read-rule-bypasses#AC-2: quoted tilde and calls without cwd > f-4ad0e7623f09 a worker-marked Bash call without cwd running a human-only gate command is denied"
  "worker-read-rule-bypasses#AC-3":
    tests:
      - "integrations/specsmd/src/hook/human-interface-guards.test.ts::worker-read-rule-bypasses#AC-3: zsh grouping in the program word > f-be8eb5d37d4d a zsh group or alternation spelling aidlc-gate is denied for a worker"
      - "integrations/specsmd/src/autonomy/human-interface-guards.test.ts::launcher-and-decision-guard#AC-1: classification of hidden gate commands > f-be8eb5d37d4d classifyCommandLine never reports no decision for a zsh group spelling aidlc-gate"
  "launcher-and-decision-guard#AC-1":
    tests:
      - "integrations/specsmd/src/hook/human-interface-guards.test.ts::launcher-and-decision-guard#AC-1: launchers hiding a human-only gate command > f-03d51c139a11 a substitution of the outer double quotes inside a single-quoted gate argument of a launcher command string is denied for a worker"
      - "integrations/specsmd/src/hook/human-interface-guards.test.ts::launcher-and-decision-guard#AC-1: launchers hiding a human-only gate command > f-11214ba1099d xargs with a long option and a separate value before aidlc-gate is denied for a worker"
      - "integrations/specsmd/src/hook/human-interface-guards.test.ts::launcher-and-decision-guard#AC-1: launchers hiding a human-only gate command > f-11214ba1099d property: any xargs long option with a separate value before aidlc-gate is denied for a worker"
      - "integrations/specsmd/src/hook/human-interface-guards.test.ts::launcher-and-decision-guard#AC-1: launchers hiding a human-only gate command > f-42ff26b7e693 coproc and trap running a human-only gate command are denied for a worker"
      - "integrations/specsmd/src/hook/human-interface-guards.test.ts::launcher-and-decision-guard#AC-1: launchers hiding a human-only gate command > f-fac8eb31064e ssh remote-command words with a quoted substitution naming the gate subcommand are denied for a worker"
      - "integrations/specsmd/src/hook/human-interface-guards.test.ts::launcher-and-decision-guard#AC-1: launchers hiding a human-only gate command > f-fc28115d103a a worker shell that reads its script from input is denied even when the line names no gate program"
      - "integrations/specsmd/src/autonomy/human-interface-guards.test.ts::launcher-and-decision-guard#AC-1: classification of hidden gate commands > f-11214ba1099d classifyCommandLine reads aidlc-gate after xargs long options with separate values as the abort decision"
      - "integrations/specsmd/src/autonomy/human-interface-guards.test.ts::launcher-and-decision-guard#AC-1: classification of hidden gate commands > f-11214ba1099d decide-allowed classifies an xargs long-option line as the human abort decision"
      - "integrations/specsmd/src/autonomy/human-interface-guards.test.ts::launcher-and-decision-guard#AC-1: classification of hidden gate commands > f-42ff26b7e693 classifyCommandLine reads a gate command run by coproc or by trap as the abort decision"
      - "integrations/specsmd/src/autonomy/human-interface-guards.test.ts::launcher-and-decision-guard#AC-1: classification of hidden gate commands > f-fac8eb31064e classifyCommandLine never reports no decision for ssh words that a remote shell expands into a gate subcommand"
      - "integrations/specsmd/src/autonomy/human-interface-guards.test.ts::launcher-and-decision-guard#AC-1: classification of hidden gate commands > f-03d51c139a11 classifyCommandLine never reports no decision for a launcher string whose outer double quotes expand the gate subcommand"
      - "integrations/specsmd/src/run/profile.test.ts::worker allow list without aidlc-run finish > finish-refused-for-worker the worker allow list has no aidlc-run finish rule in any launcher form while the other allow and deny rules stay"
  "launcher-and-decision-guard#AC-2":
    manual: "f-ece85859884b: the gate side is already closed (autonomy/trusted-root.test.ts PC-5); the remaining caller aidlc-run ask (src/run/questions/worktrees.ts) is outside owned_paths and waits for the answer to the question to the coordinator; checked at CP-C against the triage table of vc-01-plan.md"
  "launcher-and-decision-guard#AC-3":
    tests:
      - "integrations/specsmd/src/autonomy/human-interface-guards.test.ts::launcher-and-decision-guard#AC-3: budget raise without a bolt state > f-6f53c0ef247d at autonomous a budget raise of a bolt without verification/state.json is a human decision while a present state leaves it to the coordinator"
  "guard-findings-settlement#AC-1":
    manual: "The tool-level refusals that back accepted limits already exist and pass (integrations/specsmd/src/gate/loop/worker-role.test.ts, describe 'runner-plan PC-1: refusal independent of the start form', e.g. 'PC-1 refuses a gate command piped into sh' for the role-cleared variant of f-fc28115d103a), so they cannot fail at the red gate; each accepted limit names its refusal test in vc-03-implementation-notes.md; checked at CP-C"
  "guard-findings-settlement#AC-2":
    manual: "Settlement of the 19 FR-3 findings (fixed, already closed or accepted) is recorded in the table of vc-03-implementation-notes.md; a document check, not executable; checked at CP-C against the triage table of vc-01-plan.md"
properties:
  - { ref: "worker-read-rule-bypasses#AC-1", test: "integrations/specsmd/src/hook/human-interface-guards.test.ts::worker-read-rule-bypasses#AC-1: sed labels and branches end at a semicolon > f-115e18bdad50 property: any label or branch followed by a semicolon and a write or run command is a problem" }
  - { ref: "launcher-and-decision-guard#AC-1", test: "integrations/specsmd/src/hook/human-interface-guards.test.ts::launcher-and-decision-guard#AC-1: launchers hiding a human-only gate command > f-11214ba1099d property: any xargs long option with a separate value before aidlc-gate is denied for a worker" }
extensions: {}
```

## Properties

- `worker-read-rule-bypasses#AC-1`: For any sed script in which a label or branch command is followed by `;` and a `w`,
  `W`, `e` or `s///w|e` command, the read check SHALL report a problem -
  `integrations/specsmd/src/hook/human-interface-guards.test.ts::worker-read-rule-bypasses#AC-1: sed labels and branches end at a semicolon > f-115e18bdad50 property: any label or branch followed by a semicolon and a write or run command is a problem`;
  generator: print prefix (`""`, `p;`, `1d;`, `N;`, `/x/p;`) x label or branch with optional address and label
  (`b`, `t`, `T`, `:a`, `: a`, `ba`, `b end`, `t loop`, `T x`, `$!ba`, `/x/b`, `1,3t`, `/y/!T done`) x separator
  (`;`, ` ;`, `; `) x writer (`w`, `W`, `e`, `e date`, `s///w`, `s///gw`, `s///e`, `s|||w`, `1w f`, `$e`); 200 runs.
- `launcher-and-decision-guard#AC-1`: For any long option of `xargs` with a separate value placed before `aidlc-gate`,
  the decision guard SHALL deny a worker line that runs a human-only gate command -
  `integrations/specsmd/src/hook/human-interface-guards.test.ts::launcher-and-decision-guard#AC-1: launchers hiding a human-only gate command > f-11214ba1099d property: any xargs long option with a separate value before aidlc-gate is denied for a worker`;
  generator: 1..3 options from `--max-args|--max-procs|--max-chars <1..4096>`, `--delimiter <x|,|:>`,
  `--arg-file <path>`, `--process-slot-var <name>` x human-only subcommand (abort, checkpoint, resume, budget); 50 runs.

## Manual Criteria

- `launcher-and-decision-guard#AC-2`: f-ece85859884b; gate side already closed, the `aidlc-run ask` caller is outside
  `owned_paths` and waits for the coordinator answer; checked at CP-C.
- `guard-findings-settlement#AC-1`: the tool-level refusals of the accepted limits exist and pass already
  (`gate/loop/worker-role.test.ts` PC-1 tests), so they cannot be red tests; named per accepted finding in
  `vc-03-implementation-notes.md`; checked at CP-C.
- `guard-findings-settlement#AC-2`: settlement table in `vc-03-implementation-notes.md`; checked at CP-C.

## Extensions

none
