---
stage: implement
bolt: git-model-branches-44ef99e2
created: 2026-10-19T22:45:00Z
---

# Implementation Notes - git-model

## Summary

`aidlc-git intent start` now adopts the branch of the current work tree as the topic branch (or creates
`<type>/<name>` from a protected branch with `git switch -c`) and writes an `aidlc-git-state/v2` intent block with the
resolved target branch; `bolt start` runs a session bolt on the topic branch by default and creates `bolt/<bolt-id>`
with a provider worktree only with `--isolated` or `bolt_branches: always`. Stage branches are gone: `topic start`,
`stage start` and `integrate --stage` answer with exit 2 and guidance and are hidden from the help, inception and
operations commits go to the topic branch, and `pr prepare` / `intent finish` take the range and MR/PR target from the
intent's `target_branch`. All 107 tests of the bolt's traceability pass, and so do the suites of `src/git`, `src/hook`
and `src/shared` (2561 passed, 1 skipped). One locked vendored wiring test conflicts with remove-stage-branches#AC-7
and is reported as a conflict.

## Files Changed

- [x] `integrations/specsmd/src/git/commands/start.ts` - `intent start` (adoption, creation from a protected branch,
  refusals, idempotent rerun, target resolution), `bolt start` with a session path and an isolated path, and the
  hidden removed forms `topic start` / `stage start` that throw a usage error with guidance; the old topic and stage
  creation code is removed.
- [x] `integrations/specsmd/src/git/commands/start-context.ts` - validates `target_branch` (exit 7) instead of
  `base_branch`; new shared guidance text of the removed stage forms.
- [x] `integrations/specsmd/src/git/cli.ts` - registers `intent start` inside the existing `intent` group next to
  `intent finish` (the group itself stays in `finish.ts`, which is not changed).
- [x] `integrations/specsmd/src/shared/cli.ts` - optional `hidden` flag on commands and options; hidden entries are
  parsed and run but left out of the help and of the "a sub-command is required" list. Other CLIs set no flag and are
  unaffected.
- [x] `integrations/specsmd/src/git/config/config.ts` - `GitConfig.base_branch` renamed to `target_branch`;
  `base_branch` is accepted as a read alias, both keys with different values are a configuration error naming
  `target_branch`; new key `bolt_branches` (`when-isolated` default, `always`).
- [x] `integrations/specsmd/src/schema/git-config.schema.json` - `target_branch`, `base_branch` marked deprecated,
  `bolt_branches`.
- [x] `integrations/specsmd/src/git/commands/config-init.ts` - writes `target_branch` and `bolt_branches` instead of
  `base_branch`.
- [x] `integrations/specsmd/src/git/rules/branch-names.ts` - kind `bolt` for `bolt/<kebab-id>` (malformed `bolt/...`
  names and a bare `bolt` are `invalid`); builder of `bolt/<bolt-id>` with the `name_max_length` check naming the bolt
  id. `buildBranchName` and the `work` classification are unchanged.
- [x] `integrations/specsmd/src/hook/git-rules.ts` - the expected-names text of the branch-name rule (shared with the
  repository git hooks) lists `bolt/<bolt-id>`.
- [x] `integrations/specsmd/src/git/state/git-state.ts` - schema constant `aidlc-git-state/v2`, the symlink check is
  exported, `writeGitBlock` gains a replace mode so a written block holds exactly the given keys while the rest of the
  frontmatter keeps its bytes.
- [x] `integrations/specsmd/src/git/commands/commit-files.ts` - the bolt record also carries the `status` key.
- [x] `integrations/specsmd/src/git/commands/commit.ts` - inception and operations commits target the recorded
  `topic_branch` (old `<stage>_branch` keys are ignored); every `complete` commit of a bolt ends with the trailer
  paragraph `Bolt: <bolt-id>` / `Intent: <intent-id>`.
- [x] `integrations/specsmd/src/git/commands/integrate.ts` - `--stage` is refused with exit 2 and the stage guidance
  before any other check (also together with `--bolt`) and is hidden from the help; `--bolt` is required otherwise.
- [x] `integrations/specsmd/src/git/commands/integrate-resolve.ts` - a recorded `bolt/<bolt-id>` is accepted as the
  branch of a bolt target; without a record in the current tree an existing `bolt/<bolt-id>` is used before the old
  built work name.
- [x] `integrations/specsmd/src/git/commands/topic-file.ts` - `pr prepare` / `intent finish` use `target_branch` of the
  intent block (validated as a ref name, exit 3 when git refuses it), falling back to the project `target_branch`; a
  missing `<remote>/<target>` is refused naming it.
- [x] `integrations/specsmd/src/git/finish/checks.ts` - the stage integration check is removed.
- [x] `integrations/specsmd/src/git/commands/status.ts` - stage entries removed from the result and the text; the
  topic merge target is `target_branch` of the block, otherwise the project value; bolts are also matched to
  `bolt/<bolt-id>` built from their ids.
- [x] `integrations/specsmd/src/git/ids/check.ts` - a bolt id is taken by the branch `bolt/<bolt-id>` built from it.
- [x] `integrations/specsmd/src/git/commands/flow.ts`, `integrations/specsmd/src/git/commands/publish.ts` - read the
  renamed `target_branch`; release and hotfix semantics unchanged.
- [x] `memory-bank/bolts/git-model-branches-44ef99e2/vc-03-implementation-notes.md` - this document.

## Decisions

- **Order of checks in `intent start`**: argument shape first (intent id, `--type`, `--name`, `--target` format; exit 2
  before any repository access), then detached `HEAD`, `--type`/`--name` on an adoptable branch (exit 2), symlinked
  `requirements.md` (exit 3), an existing block with `topic_branch` (exit 0 "already started" on the same branch
  without writing, exit 3 on another), then creation or adoption and the target checks; the branch is switched and the
  block written only after every check passed, so a refusal leaves refs, worktrees and files unchanged.
- **Target of a hotfix topic**: without `--target`, a `hotfix/<name>` topic records `main` as its target (the old
  `topic start` recorded `main` as the base of a hotfix); every other topic records the project `target_branch`.
- **Target existence**: checked against `refs/heads/<target>` or `refs/remotes/<remote>/<target>` without a fetch;
  no local branch is created for a remote-only target.
- **Intent target in delivery**: only `target_branch` of the intent block overrides the project value; an old
  `base_branch` key inside an intent block is not read (configurable-target-branch AC-6).
- **Session vs isolated**: decided by `--isolated` or `bolt_branches: always`; the session path requires the current
  branch to be the topic branch and no other bolt of the intent with `git.branch` equal to the topic branch and a status
  other than `complete` (scanned in the current work tree, so uncommitted session records count).
- **Already started**: a bolt is refused when a branch recorded in its `bolt.md` at the topic tip or in the current
  tree exists (for a session bolt that is the topic branch) or when `bolt/<bolt-id>` exists locally or on the remote;
  the message names the recorded worktree or the worktree that has the branch checked out.
- **Blocks written whole**: intent and bolt starts replace the `git:` block instead of merging it, so no
  `integrated_commit` or stage key survives from a planned file.
- **Removed forms**: `topic` and `stage` stay registered with their old options (hidden) so the vendored skill wiring
  tests still find the option names, and each form throws its own usage error instead of "unknown command".

## Deviations

- `integrate-resolve.ts` also falls back to an existing `bolt/<bolt-id>` when no branch is recorded in the current
  tree (the plan names only the recorded branch). Without it an isolated bolt whose record lives only in its own
  worktree could not be integrated from the topic worktree; the name is built from the id, never parsed.
- `checkWorkBranches` of `intent finish` still lists only old-form work branches; unmerged `bolt/<bolt-id>` branches
  are left to `git-model-integration`, since mapping them to an intent would require parsing ids from names.

## Conflicts Raised

- `c-1a0d0a77ee26` - test
  `integrations/specsmd/test/vendored-git-wiring-inception.test.ts::inception skills call aidlc-git > review integrates the inception stage after Checkpoint 4`,
  criterion `remove-stage-branches#AC-7`. The vendored review skill still calls `aidlc-git integrate --stage
  inception`, and the test reads the accepted options from `aidlc-git integrate --help`, so it needs `--stage` listed;
  the locked test of AC-7 requires that help to contain no `--stage`. The two locked tests cannot both pass until the
  skill text and the wiring test are updated (`methodology-docs-skills`). Resolved `test-wrong` (approved by Egor
  Morozov through the coordinator): the option-acceptance check of the `integrate` call was removed from that test,
  lock epoch 2 (amendment).

## Green Gate

- Attempt 1 (`verification/gates/green-0-1.json`): exit 3, build/typecheck/lint pass, one failing test
  `src/models/cli/launcher.test.ts` (launcher file mode 775 from the work tree umask, not a code change); the modes of
  `integrations/specsmd/bin/*``integrations/specsmd/bin/*` were reset to 755 and the gate run again.
- Attempt 2 (`verification/gates/green-0-2.json`): exit 0; tamper, build, typecheck, lint, test, stability and
  coverage pass; reviewed tree `4086aab7087eb707e32bbb766d2b69b9a266d49d`.

## Dependencies Added

None.

## Developer Notes

- `memory-bank/git.yaml` of this repository still uses `base_branch`; the alias keeps it valid until
  `methodology-docs-skills` rewrites it.
- An end-to-end run with the built CLI on a temporary repository (intent start from `dev`, inception commit, isolated
  bolt with implement and complete commits, integrate from the topic worktree, status) succeeded; the complete commit
  ended with the two trailers.

## Fix round 2

Lock epoch 3; repro tests of findings `f-9b00f85f831a`, `f-17ef6e6127d1`, `f-69a49d4b5915`, `f-55f32264e34a`.

### Files Changed

- `integrations/specsmd/src/git/worktree/ref-format.ts` (new): `gitAcceptsBranchName`, the
  `git check-ref-format --branch` check moved out of `refs.ts` with no dependency on any error type, so that both
  `config.ts` and `refs.ts` use it without a circular import.
- `integrations/specsmd/src/git/worktree/refs.ts`: `assertRefName` and `assertConfigRefName` call
  `gitAcceptsBranchName`; their behaviour and messages are unchanged.
- `integrations/specsmd/src/git/config/config.ts`: `loadGitConfig` checks `target_branch` and `remote` with git after
  the schema validation, for a present and for an absent `git.yaml`; every value that git refuses is reported in one
  `GitConfigError` (exit 7) naming its key (configurable-target-branch#AC-7). `validateGitConfig` stays synchronous
  and unchanged.
- `integrations/specsmd/src/git/commands/start-context.ts`: `openEnvironment` no longer repeats the two
  `assertConfigRefName` calls, since `loadGitConfig` performs the same check.
- `integrations/specsmd/src/git/commands/commit.ts`: the refusal on a protected branch appends the recorded branch of
  the target (the topic branch for `--stage inception|operations`, `git.branch` for a bolt stage) and "nothing
  committed" (remove-stage-branches#AC-5).
- `integrations/specsmd/src/git/commands/start.ts`: `assertNotStarted` also tests the work branch of the previous
  branch model, `<topic>--construction--<bolt-segment>--<intent-id>` (segment from `boltSegment`), locally and on the
  remote, and refuses "already started" naming it and its worktree (short-bolt-branches#AC-4). The session exclusivity
  check moved to `assertNoActiveSession`, which scans `memory-bank/bolts/*/bolt.md` itself instead of
  `listIntentBolts` (session-bolt-on-topic#AC-5).

### Decisions

- The git check sits in `loadGitConfig`, the single loader used by every command (`status`, `id check`, the commands
  of `openEnvironment`, the hook rules), instead of being added per command. `remote` is checked together with
  `target_branch`, as `openEnvironment` already did for the commands that create refs.
- The recorded branch in the protected-branch refusal is a hint: when the target cannot be resolved in the current
  tree (no intent record, no `git.branch`, unreadable file), the refusal keeps its previous text and exit 3.
- The session scan fails closed: it reads only `intent`, `status` and `git.branch`, so a record that is invalid in
  other keys (`owned_paths`, `unit`) still counts as an active session bolt. A record that cannot be parsed at all, or
  that has no string `intent`, counts as a bolt of the intent when its directory name ends with the hash of the intent
  id; a parse failure then refuses with exit 3 naming the bolt and suggesting `--isolated`. A missing
  `memory-bank/bolts` directory means no session bolt; any other listing error refuses with exit 3.
- The old-form branch name is built from the topic, the bolt id and the intent id; no id is parsed from branch names.

### Deviations

None from the plan; all changed files are within the owned paths and requested extensions (`src/git/worktree/*`
covers the new `ref-format.ts`).

### Verification

- `npx vitest run` of the four new test files: 14 passed.
- `npx vitest run integrations/specsmd/src/git integrations/specsmd/src/hook`: 134 files, 2299 passed, 1 skipped.
- `npx vitest run integrations/specsmd/src/git/commands/start integrations/specsmd/test`: 324 files, 4603 passed,
  1 skipped.
- `npm run typecheck -w integrations/specsmd` and `npm run lint -w integrations/specsmd`: no errors, no warnings.

### Dependencies Added

None.
