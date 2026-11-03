---
stage: test
bolt: bolt-execution-finish-isolation-93c27685
created: 2026-11-02T14:40:00Z
---

# Test Plan - bolt-execution (finish isolation)

## Summary

Four existing test files under `integrations/specsmd/src/run/` were extended with 10 new tests, one of them a property
test (fast-check). Two existing tests of `finish.test.ts` were updated to the new order "worker completes the record,
coordinator finishes" (see below). No stub files are needed (`stub_files: none`): every test compiles against existing
exports (`finishRun`, `integrateRun`, `GIT_ENTRY`, `RunRefusedError`, the `aidlc-run` CLI in process) and the vendored
`bolt-complete.cjs` is spawned as a process.

Fixture: `integrations/specsmd/testdata/bolt-execution-finish-isolation-93c27685/marker-node.txt` and `marker-sh.txt`,
templates of executable markers. A planted marker writes an evidence file into a directory outside every work tree when
it runs (path, arguments, working directory), so a marker that runs is observed even after `aidlc-git integrate`
removes the bolt worktree.

The `finish` isolation tests install the real trusted toolkit in the topic worktree of the fixture before the bolt
starts (the real `bolt-complete.cjs`, the real `aidlc-git` launcher, the bolt story, a git-ignored link to the
repository `node_modules`), plant markers in the bolt worktree on the bolt branch, and run `finish` with a process
runner that executes `bolt-complete.cjs` for real. The chain of the current code (script with the bolt worktree as
working directory, `AIDLC_GIT_BIN` launcher, launcher selects the dist of its working directory) then really reaches
the planted dist entry: the tests fail on the marker evidence, which is the defect of FR-1.

Red run against the current code (`npx vitest run` of the four files): the 10 new tests fail on assertions only (marker
evidence, exit code 0 instead of 3, no `RunRefusedError`, completion script call recorded, missing wording in the
brief); no build, import or timeout failure. The existing tests of the four files pass.

Updated existing tests (`finish.test.ts`): the helper `workedBolt` now lets the worker complete and commit its record
(`status: complete`, commit `chore(<intent>): complete bolt <bolt>`) by default, and the test
`aidlc-run-wiring#AC-4 ... ` asserts that `finish` runs no completion script and merges the worker's tip unchanged
(it was `finish completes the bolt record ...` and asserted one `bolt-complete.cjs` call in the bolt worktree).

Not run here: typecheck, eslint and prettier of the changed files (`tsc`, `prettier --check` are outside the worker
permission profile); they run with the green gate.

## Tests

- `integrations/specsmd/src/run/finish.test.ts` - `finish` runs no planted marker of the bolt worktree
  (`bolt-complete.cjs`, launcher, dist entry, other toolkit scripts and launchers, a package binary, a plain script)
  for a record completed by the worker (integrated, exit 0) and a record in progress (refused, exit 3); property over
  any generated paths of the bolt worktree (finish-no-worktree-code#AC-1); a record in progress or completed only in
  the working tree is refused with exit 3, the message names the bolt and the completion, the run stays active, no
  completion script, no commit or change in the bolt worktree, no merge (finish-no-worktree-code#AC-2); with
  `AIDLC_GIT_BIN` pinned to the topic launcher, no dist of the bolt worktree runs and every `aidlc-git` call is
  `node <GIT_ENTRY>` in the topic worktree, `integrate` only (finish-no-worktree-code#AC-3); `finishRun` under
  `AIDLC_ROLE=worker` (Orca and subagent worker environments) rejects with `RunRefusedError` (exit 3) naming the worker
  before any write: `run-state.json`, `model-runs.jsonl`, topic and bolt heads, topic status unchanged, no integration
  step called (finish-refused-for-worker#AC-1)
- `integrations/specsmd/src/run/cli.test.ts` - `aidlc-run finish <own bolt> --outcome completed` from the bolt worktree
  under the Orca and the subagent worker environment exits 3 with a refusal naming the worker and writes nothing
  (finish-refused-for-worker#AC-1)
- `integrations/specsmd/src/run/integration.test.ts` - `integrateRun` with the real completion step on a real bolt
  worktree: a record in progress or completed only in the working tree is refused with `RunRefusedError` naming the bolt
  and the completion, no integration step, the run stays `running` (finish-no-worktree-code#AC-2); for a committed
  completion and for a record in progress, no completion script runs and head, index and working tree of the bolt
  worktree stay unchanged (worker-completes-record-order#AC-1); `bolt-complete.cjs` spawned in a bolt worktree with
  `AIDLC_GIT_BIN` pinned to a real launcher copy in a topic tree runs `<topic>/integrations/specsmd/dist/bin/aidlc-git.js`
  with node (`commit --intent <intent> --bolt <bolt> --stage complete`, working directory the bolt worktree) and never
  the launcher or the dist entry of the bolt worktree (finish-no-worktree-code#AC-3, worker-completes-record-order#AC-1)
- `integrations/specsmd/src/run/brief.test.ts` - the brief of an Orca and of a subagent worker states that the worker
  completes the bolt record and, after that statement, that the coordinator ends the run with `aidlc-run finish`
  (worker-completes-record-order#AC-1)

## Stubs

- none: no interface is missing; the new behaviour is reached through existing exports, the CLI and the spawned script,
  so a missing behaviour fails on an assertion.

## Traceability

The gates read exactly one fenced block with the info string `yaml aidlc-traceability` from this file, so keep a
single block and keep its keys unchanged. Test ids are `<file>::<full test name>`: the vitest full name joins the
describe and test titles with ` > `; Go uses `TestName/subtest`. Every criterion from `vc-01-plan.md` appears under
`criteria` with either `tests` or a `manual` reason. `criteria` stays a flat map keyed by criterion reference however
many criteria the bolt has; it is not split or paginated. Write `properties: []` when there are no property tests and
`extensions: {}` until the verify loop adds entries.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "finish-no-worktree-code#AC-1":
    tests:
      - "integrations/specsmd/src/run/finish.test.ts::finish runs no code of the bolt worktree > finish-no-worktree-code#AC-1 finish runs no planted marker of the bolt worktree (bolt-complete.cjs, launcher, dist file, other executable)"
      - "integrations/specsmd/src/run/finish.test.ts::finish runs no code of the bolt worktree > finish-no-worktree-code#AC-1 property: for any path of the bolt worktree, finish does not execute the file at that path"
  "finish-no-worktree-code#AC-2":
    tests:
      - "integrations/specsmd/src/run/finish.test.ts::finish runs no code of the bolt worktree > finish-no-worktree-code#AC-2 finish refuses a bolt record that is not marked complete and committed, names the missing completion and leaves the run active"
      - "integrations/specsmd/src/run/integration.test.ts::completion step of a finished run on a real bolt worktree > finish-no-worktree-code#AC-2 the complete step refuses a bolt record that is not complete and committed in the bolt worktree, names the missing completion and leaves the run active"
  "finish-no-worktree-code#AC-3":
    tests:
      - "integrations/specsmd/src/run/finish.test.ts::finish runs no code of the bolt worktree > finish-no-worktree-code#AC-3 with AIDLC_GIT_BIN pinned to the topic launcher, finish runs aidlc-git integrate from the running toolkit in the topic worktree and never the dist of the bolt worktree"
      - "integrations/specsmd/src/run/integration.test.ts::bolt-complete.cjs and AIDLC_GIT_BIN > finish-no-worktree-code#AC-3 worker-completes-record-order#AC-1 bolt-complete.cjs with AIDLC_GIT_BIN pinned to the topic launcher runs the dist beside that launcher with node and never the launcher or the dist of the bolt worktree"
  "finish-refused-for-worker#AC-1":
    tests:
      - "integrations/specsmd/src/run/finish.test.ts::finish under the worker role > finish-refused-for-worker#AC-1 finishRun refuses under AIDLC_ROLE=worker before any write: run state, run records, branches and work trees stay unchanged"
      - "integrations/specsmd/src/run/cli.test.ts::aidlc-run finish under the worker role > finish-refused-for-worker#AC-1 aidlc-run finish of the own bolt under AIDLC_ROLE=worker exits 3 with a refusal and writes nothing"
  "finish-refused-for-worker#AC-2":
    manual: "The worker allow list is rendered by profile.ts, owned by the human-interface-guards bolt (handed over in vc-01-plan.md); checked at CP-C that the hand-over is recorded, and by the profile tests of that bolt."
  "worker-completes-record-order#AC-1":
    tests:
      - "integrations/specsmd/src/run/integration.test.ts::completion step of a finished run on a real bolt worktree > worker-completes-record-order#AC-1 the completion commit is the one the worker made in the bolt worktree: finish runs no completion script and makes no commit or staged change there"
      - "integrations/specsmd/src/run/integration.test.ts::bolt-complete.cjs and AIDLC_GIT_BIN > finish-no-worktree-code#AC-3 worker-completes-record-order#AC-1 bolt-complete.cjs with AIDLC_GIT_BIN pinned to the topic launcher runs the dist beside that launcher with node and never the launcher or the dist of the bolt worktree"
      - "integrations/specsmd/src/run/brief.test.ts::brief of a started run > worker-completes-record-order#AC-1 the brief of a worker states that the worker completes the bolt record before the coordinator ends the run with aidlc-run finish"
  "worker-completes-record-order#AC-2":
    manual: "Skills and docs (docs/en, docs/ru, .specsmd skills) are handed over to the docs-sync bolt (vc-01-plan.md); their bilingual text is reviewed at CP-C of that bolt. The run brief wording is covered by the brief test under worker-completes-record-order#AC-1."
properties:
  - { ref: "finish-no-worktree-code#AC-1", test: "integrations/specsmd/src/run/finish.test.ts::finish runs no code of the bolt worktree > finish-no-worktree-code#AC-1 property: for any path of the bolt worktree, finish does not execute the file at that path" }
extensions: {}
```

## Properties

- `finish-no-worktree-code#AC-1`: for any set of paths of the bolt worktree (each holding an executable marker
  committed on the bolt branch, in addition to the fixed toolkit paths) and either record state (completed and
  committed, in progress), `finish --outcome completed` executes none of them and starts no process whose program or
  script is a file of the bolt worktree -
  `integrations/specsmd/src/run/finish.test.ts::finish runs no code of the bolt worktree > finish-no-worktree-code#AC-1 property: for any path of the bolt worktree, finish does not execute the file at that path`;
  generator: fast-check `uniqueArray` of 1..4 relative paths of 1..3 segments `[a-z][a-z0-9-]{0,7}` with an extension
  from `""`, `.sh`, `.js`, `.cjs`, `.mjs`, outside the fixture directories and not nested in each other, and the record
  state; 3 runs plus the fixed example (`in-progress`, `scripts/complete.cjs`, `run.sh`), `endOnFailure` (no
  shrinking: each run builds a git fixture)

## Manual Criteria

- `finish-refused-for-worker#AC-2`: the worker allow list is produced by `profile.ts`, outside the owned paths of this
  bolt; handed over to the `human-interface-guards` bolt (removal of `aidlc-run finish <bolt>` from the allow list);
  checked at CP-C that the hand-over is recorded in the report.
- `worker-completes-record-order#AC-2`: skills and docs in both languages are handed over to the docs-sync bolt;
  checked at CP-C of that bolt. The run brief part is automated (brief test above).

## Extensions

Tests added in the verify loop, one entry per load-bearing finding. Record the same links in the `extensions` map of
the traceability block with the lock epoch that included them.

- none yet.
