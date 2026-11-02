---
stage: plan
bolt: bolt-execution-finish-isolation-93c27685
created: 2026-11-02T09:00:00Z
---

# Plan - bolt-execution

## Objective

`aidlc-run finish` executes no code of the bolt worktree, is refused under `AIDLC_ROLE=worker` before any write, and
follows the order "worker completes the bolt record, coordinator finishes". Covers stories finish-no-worktree-code,
finish-refused-for-worker, worker-completes-record-order (FR-1). Parts outside the owned paths are handed over (see
Scope).

## Criteria

### finish-no-worktree-code

- `finish-no-worktree-code#AC-1`: **Given** a bolt worktree with executable markers planted at `bolt-complete.cjs`, the `aidlc-git` launcher, a dist file and any other executable path, **When** `finish` runs, **Then** no marker runs
- `finish-no-worktree-code#AC-2`: **Given** a bolt record not marked complete, **When** `finish` runs, **Then** it refuses and names the missing completion
- `finish-no-worktree-code#AC-3`: **Given** `AIDLC_GIT_BIN` pinned to the topic launcher, **When** `finish` runs, **Then** the dist of the topic worktree is used, not the dist of the bolt worktree
- Edge cases: `none`

### finish-refused-for-worker

- `finish-refused-for-worker#AC-1`: **Given** `AIDLC_ROLE=worker`, **When** `aidlc-run finish <own bolt>` runs, **Then** it exits with a refusal before any write
- `finish-refused-for-worker#AC-2`: **Given** the worker permission profile, **When** its allow list is rendered, **Then** `aidlc-run finish` is not in it
- Edge cases: `none`

### worker-completes-record-order

- `worker-completes-record-order#AC-1`: **Given** a worker that reports done, **When** the bolt record is completed, **Then** the completion commit is made in the bolt worktree by the worker or by the coordinator with tools of the topic worktree only
- `worker-completes-record-order#AC-2`: **Given** the skills and docs that describe finish, **When** read, **Then** they describe the order in both languages
- Edge cases: `none`

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts` plus the override `.specsmd/aidlc/scripts/bolt-complete.cjs`
  (declared under `verification.production_globs` in `bolt.md`, reason: the script is an owned production file outside
  the profile default).
- `test_globs`: profile defaults.
- `stub_files`: none.
- Public interfaces touched: `finishRun` / `runFinishCommand` / `finishSpec` (`aidlc-run finish`), `IntegrationSteps.complete`
  (`CompleteInput`) in `integration.ts`, `bolt-complete.cjs` choice of the `aidlc-git` executable, text of the run brief.
- Design: `finish` (outcome `completed`) reads the bolt record of the bolt worktree as data (frontmatter, `git` query) and
  refuses with `RunRefusedError` naming the missing completion when `status` is not `complete` or the completion is not
  committed; it never runs `bolt-complete.cjs`, never commits in the bolt worktree. `aidlc-git integrate` is started
  with the dist of the running `aidlc-run` (topic). `finishRun` refuses under `AIDLC_ROLE=worker` first. The worker-only
  branch of `finishRoot` in `cli.ts` becomes unreachable and is removed. `bolt-complete.cjs` with `AIDLC_GIT_BIN`
  pointing to a launcher runs `<launcher root>/dist/bin/aidlc-git.js` with `node`, not the launcher (which selects the
  dist from its working directory).
- Handed over (not in owned paths, recorded in the notes and the report): removal of `finish <bolt>` from the worker
  allow list (`profile.ts`, bolt of `human-interface-guards`; `finish-refused-for-worker#AC-2`) and the skills/docs
  text in both languages (docs-sync bolt; `worker-completes-record-order#AC-2`).

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `finish-no-worktree-code#AC-1` | finish.test.ts :: finish runs no planted marker of the bolt worktree (bolt-complete.cjs, launcher, dist file, other executable) | markers write a file when executed |
| `finish-no-worktree-code#AC-2` | finish.test.ts :: refuses a bolt record not marked complete and names the completion; integration.test.ts :: complete step refuses a record that is not complete | |
| `finish-no-worktree-code#AC-3` | finish.test.ts :: pinned AIDLC_GIT_BIN uses the topic dist; bolt-complete.cjs test :: AIDLC_GIT_BIN launcher resolves the dist beside the launcher | cjs run on a fixture |
| `finish-refused-for-worker#AC-1` | finish.test.ts :: refuses under AIDLC_ROLE=worker before any write; cli.test.ts :: finish command exit code | run-state and records unchanged |
| `finish-refused-for-worker#AC-2` | manual | handed over to `human-interface-guards` (`profile.ts`) |
| `worker-completes-record-order#AC-1` | integration.test.ts :: completion commit comes from the worker record; no commit created by finish in the bolt worktree; bolt-complete.cjs uses the topic aidlc-git | |
| `worker-completes-record-order#AC-2` | manual | docs and skills handed over to the docs-sync bolt; brief.test.ts :: run brief names the order |

## Properties

- `finish-no-worktree-code#AC-1`: For any path of the bolt worktree, `finish` SHALL NOT execute the file at that path.

## Security Surface

- Entry points: `aidlc-run finish <bolt> --outcome ...` arguments and environment (`AIDLC_ROLE`, `AIDLC_BOLT`,
  `AIDLC_COORDINATOR_ROOT`, `AIDLC_GIT_BIN`), `bolt.md` of the bolt worktree.
- Trust boundaries: the bolt worktree and its branch are written by the worker (untrusted); the topic worktree and the
  running dist are trusted.
- Sinks: process execution (`git`, `node` of `aidlc-git integrate`), `git` in the bolt worktree (config, hooks),
  `run-state.json`, `model-runs.jsonl`, topic commits.

## Loop Settings

- Review: one review round after the green gate, at the end of the bolt (`loop.rule_version` 2 of the snapshot)
- `max_fix_passes`: 1 (project default)
- Justification: three Must stories with a security risk (code execution outside the worker profile), about eight
  criteria, small code surface; one fix pass is enough.

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `production_globs` | `integrations/specsmd/src/**/*.ts`, `.specsmd/aidlc/scripts/bolt-complete.cjs` | the script is an owned production file outside the profile default |

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist: `none`.
