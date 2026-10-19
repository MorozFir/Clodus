---
id: remove-stage-branches
unit: git-model
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: git-model-branches-44ef99e2
implemented: true
---

# Story: remove-stage-branches

## User Story

**As a** developer
**I want** inception and operations artifacts committed directly on the topic branch
**So that** an intent creates no inception or operations branch, worktree or stage integration merge

## Acceptance Criteria

- [ ] **Given** any arguments, **When** `aidlc-git stage start --intent <id> --stage inception` runs, **Then** it exits
  2 with a message that stage branches no longer exist and names
  `aidlc-git commit --intent <id> --stage inception|operations` on the topic branch; no branch, worktree or file is
  created
- [ ] **Given** any arguments, **When** `aidlc-git integrate --intent <id> --stage inception` runs, **Then** it exits 2
  with the same guidance and nothing is merged
- [ ] **Given** an intent started with `intent start` and the topic worktree on `topic_branch`, with changes under
  `memory-bank/intents/<id>/` and in `memory-bank/bolts/<bolt-id>/bolt.md` of bolts whose `intent` is `<id>`, **When**
  `aidlc-git commit --intent <id> --stage inception --summary <text>` runs, **Then** it exits 0 and one commit on the
  topic branch contains exactly those paths
- [ ] **Given** changes under `memory-bank/intents/<id>/`, **When**
  `aidlc-git commit --intent <id> --stage operations --summary <text>` runs on the topic branch, **Then** it exits 0 and
  the commit contains only paths under that directory
- [ ] **Given** a checked-out branch that is not the recorded `topic_branch` of the intent, **When**
  `aidlc-git commit --intent <id> --stage inception --summary <text>` runs, **Then** it exits 3 naming the topic branch,
  and nothing is committed
- [ ] **Given** a temporary repository, **When** an intent runs `intent start` -> `commit --stage inception` ->
  `bolt start <bolt-id>` (session) -> bolt commits -> `commit --stage operations` -> `intent finish <id> --no-fetch`,
  **Then** `git for-each-ref refs/heads` lists only `main`, `dev` and the topic branch, and no `git:` block contains a
  key that starts with `inception_` or `operations_`
- [ ] **Given** the command help, **When** `aidlc-git --help` runs, **Then** neither `stage start` nor
  `integrate --stage` is listed as an available form

## Technical Notes

- Remove `runStageStart` and its registration (`integrations/specsmd/src/git/commands/start.ts:173-227`, `:476-498`);
  keep a stub that prints the usage error.
- `integrate --stage`: option parsing in `src/git/commands/integrate.ts:651-677`, record files for stages
  `:191-205`, `stage-integrated` events `:237-244`; `INTENT_STAGES` `:66`.
- `aidlc-git commit`: target resolution reads `<stage>_branch` (`src/git/commands/commit.ts:60-95`) and refuses when
  the checked-out branch differs (`commit.ts:296-300`); for inception and operations the expected branch becomes
  `topic_branch`. Stage paths stay as in `stagePaths` (`src/git/commands/commit-paths.ts:25-50`), including the
  `bolt.md` files of the intent's bolts for inception.
- `intent finish` stage check (`src/git/finish/checks.ts:215-248`, `checkStages`) is removed.
- `status` stage entries (`src/git/commands/status.ts:242-284`, `inception`/`operations` fields of `IntentEntry`) are
  removed from the result.
- The protected-branch guard (`src/hook/git-rules.ts:1653-1700`) is unchanged: the topic branch is never protected.

## Dependencies

### Requires
- intent-start-on-current-branch

### Enables
- git-block-migration

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Inception commit with a `bolt.md` of a bolt of another intent changed | That file is not staged; a warning names the changes outside the stage paths |
| `commit --stage inception` with nothing changed in the stage paths | Exit 3 "nothing to commit in the stage paths" (as today) |
| Intent block still has an old `inception_branch` (not migrated) | `commit --stage inception` uses `topic_branch`; old keys are ignored |
| `commit --stage construction` without `--bolt` | Exit 2 (as today) |

## Out of Scope

- Skill and documentation changes that remove stage branches from the process text (`methodology-docs`)
- Migration of old stage keys (`git-block-migration`)
