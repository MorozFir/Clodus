---
stage: plan
bolt: orca-live-check-smoke-ba4ddd98
created: 2026-10-11T14:05:00Z
---

# Plan - orca-live-check

## Objective

Close FR-4 of intent `git-workflow-followups-ba4ddd98`: check the Orca provider of `aidlc-git` against the live runtime and
fix the defects that the first live use (2026-10-11) exposed (asynchronous `orca worktree rm`, non-idempotent rerun of
`integrate`), and include the planned bolts and the story index in the inception stage commit (deferred finding
`f-27b9620de452`). Stories: `orca-provider-live-smoke`, `inception-commit-paths`.

Live evidence recorded in this session (Orca app 1.4.224, runtime ready), files in `live-evidence/`:

- `worktree-create-reply.json`: real reply of `orca worktree create --name aidlc-live-probe --base-branch HEAD --no-parent
  --json`. `result.worktree` carries `path`, `head`, `branch` as `refs/heads/<account>/<name>` and ~40 further fields;
  `result` has `lineage`, `workspaceLineage`, `warnings`, `catalogVersion`; the envelope has `id`, `ok`, `_meta`.
- `worktree-rm-reply.json`: real reply of `orca worktree rm --worktree path:<path> --json`:
  `{"removed": true, "removing": true}`. The worktree directory was still present 8 ms after the reply and gone ~1 s
  later; Orca deleted the branch itself in the same step. This is the asynchronous behavior behind the exit 3 of
  `integrate --stage inception` on 2026-10-11.

## Criteria

The three acceptance criteria of `orca-provider-live-smoke` and the two of `inception-commit-paths` are verbatim. The
edge cases come from the live observations of the task (FR-4) and are not stated in the story files.

### orca-provider-live-smoke

- `orca-provider-live-smoke#AC-1`: **Given** `AIDLC_GIT_LIVE_ORCA=1` and a reachable Orca runtime, **When** the live test runs, **Then** the reply of the real `orca worktree create --json` is parsed by the provider, the branch rename and the recorded path are verified, and the worktree is removed again
- `orca-provider-live-smoke#AC-2`: **Given** the variable unset or Orca unreachable, **When** the suite runs, **Then** the live test is skipped
- `orca-provider-live-smoke#AC-3`: **Given** the recorded real reply, **When** the fake Orca fixture is compared with it, **Then** the fixture uses the same shape
- `orca-provider-live-smoke#EC-1`: `orca worktree rm` answers before the worktree is gone (live reply `removed: true, removing: true`) -> the Orca provider `remove` polls (bounded) until `git worktree list` no longer registers the worktree and deletes the branch only if it still exists; a branch that Orca deleted itself is not an error; when the worktree stays registered after the bound it refuses (exit 3), names the worktree and keeps the branch
- `orca-provider-live-smoke#EC-2`: `aidlc-git integrate` is run again after a completed integration (record committed in the topic, work branch and worktree already removed) -> exit 0, reported as already integrated, nothing merged or removed; the same state for a bolt target and a stage target
- `orca-provider-live-smoke#EC-3`: `aidlc-git integrate` is run for a work branch that does not exist and has no recorded integration -> still refused with exit 3 (`does not exist; nothing merged`)

### inception-commit-paths

- `inception-commit-paths#AC-1`: **Given** an inception with new `memory-bank/bolts/<bolt-id>/bolt.md` files whose `intent` is the given intent and a changed `memory-bank/story-index.md`, **When** `aidlc-git commit --intent <id> --stage inception` runs, **Then** these files are part of the commit and no warning lists them
- `inception-commit-paths#AC-2`: **Given** a bolt directory of another intent changed in the work tree, **When** the inception commit runs, **Then** it is not committed and is listed in the warning
- `inception-commit-paths#EC-1`: a `bolt.md` that cannot be read as a bolt record (no frontmatter, no `intent`) or a bolt directory name that is not a valid identifier -> not committed, listed in the warning, the commit does not fail
- `inception-commit-paths#EC-2`: `memory-bank/story-index.md` is unchanged and the intent has no new bolt -> the commit contains only the intent directory, as before
- `inception-commit-paths#EC-3`: other files in the bolt directory of the intent (for example `vc-01-plan.md`) -> not part of the inception commit, listed in the warning

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts` (profile default); this bolt changes only
  `integrations/specsmd/src/git/worktree/orca-provider.ts`, `.../git-run.ts` (poll and branch helpers),
  `.../commands/integrate.ts`, `.../commands/integrate-resolve.ts`, `.../commands/commit.ts`,
  `.../commands/commit-paths.ts`, `.../commands/commit-files.ts`
- `test_globs`: profile defaults; new tests `src/git/worktree/orca-provider-remove.test.ts`,
  `src/git/worktree/orca-live.test.ts`, `src/git/worktree/orca-fixture.test.ts`,
  `src/git/commands/integrate-rerun.test.ts`, `src/git/commands/commit-inception.test.ts`; helper
  `src/git/worktree/test-helpers.ts` (fake with delayed removal, fake reply in the real shape); fixture
  `integrations/specsmd/testdata/orca/worktree-create-reply.json` (sanitized copy of the recorded reply)
- `owned_paths` (written to `bolt.md` at CP-A):
  `integrations/specsmd/src/git/worktree/**`, `integrations/specsmd/src/git/commands/integrate*.ts`,
  `integrations/specsmd/src/git/commands/commit*.ts`, `integrations/specsmd/testdata/orca/**`
- `stub_files`: none (the snapshot of `stub_files` is taken at `aidlc-gate init`; vitest strips types, so the tests that pass
  the new optional `removal` option compile for the runner and fail by assertion because the present `remove` ignores it)
- Public interfaces touched: `OrcaProviderOptions.removal?: { timeoutMs?: number; intervalMs?: number }` (defaults 30000 and
  250); `WorktreeProvider.remove` of the Orca provider (waits, then deletes the branch only if it exists); exit code and
  text of `aidlc-git integrate` for a repeated run (0 instead of 3); the path set of `aidlc-git commit --stage inception`
  (adds `memory-bank/bolts/<id>/bolt.md` of the intent and `memory-bank/story-index.md`); the JSON `warnings` of the commit
- Not touched: `src/hook`, `githooks`, `src/gate` (parallel bolts)

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `orca-provider-live-smoke#AC-1` | manual | Needs a live runtime and creates a real worktree. Checked by the opt-in test `orca-live.test.ts` run by the orchestrator with `AIDLC_GIT_LIVE_ORCA=1` in round 1 of the verify stage; the run output is quoted in the report |
| `orca-provider-live-smoke#AC-2` | manual | A test skipped by design cannot fail at red. Checked by the vitest JSON of the green gate (live test reported as skipped without the variable) plus an unplanned regression test of the switch helper |
| `orca-provider-live-smoke#AC-3` | manual | The aligned fake and the comparison are both test-side, so the comparison passes as soon as the helper is aligned and cannot be red. Checked by the unplanned regression test `orca-fixture.test.ts` (client parses the recorded reply; the fake reply has the recorded key structure) |
| `orca-provider-live-smoke#EC-1` | `src/git/worktree/orca-provider-remove.test.ts` :: waits for a delayed worktree removal and deletes the branch; `... :: does not fail when the runtime deleted the branch itself`; `... :: refuses when the worktree stays registered after the bound and keeps the branch` | Fake client removes worktree after a delay; recording git runner checks the `branch -D` call |
| `orca-provider-live-smoke#EC-2` | `src/git/commands/integrate-rerun.test.ts` :: rerun of a completed bolt integration exits 0 as already integrated; `... :: rerun of a completed stage integration exits 0 as already integrated`; `... :: integrate with an asynchronous Orca removal completes with exit 0` | Real git repositories, fake Orca with delayed removal |
| `orca-provider-live-smoke#EC-3` | `src/git/commands/integrate-rerun.test.ts` :: missing work branch without a recorded integration still exits 3 | Regression guard for the new rerun path |
| `inception-commit-paths#AC-1` | `src/git/commands/commit-inception.test.ts` :: commits the bolt.md files of the intent and the story index without a warning | |
| `inception-commit-paths#AC-2` | `src/git/commands/commit-inception.test.ts` :: leaves the bolt directory of another intent uncommitted and lists it in the warning | |
| `inception-commit-paths#EC-1` | `src/git/commands/commit-inception.test.ts` :: skips a bolt.md without an intent and an invalid bolt directory name and lists them | |
| `inception-commit-paths#EC-2` | `src/git/commands/commit-inception.test.ts` :: commits only the intent directory when the story index and the bolts are unchanged | May pass at red; if so it is an unplanned regression test, not a planned one |
| `inception-commit-paths#EC-3` | `src/git/commands/commit-inception.test.ts` :: does not commit other files of the bolt directory | May pass at red; if so it is an unplanned regression test, not a planned one |

## Properties

- `orca-provider-live-smoke#EC-1`: For any removal delay shorter than the bound, `remove` SHALL return after the worktree is no longer registered and leave no branch behind.
- `inception-commit-paths#AC-2`: For any bolt whose `intent` differs from the given intent, the inception commit SHALL not contain its files.

## Security Surface

- Entry points: `aidlc-git commit --stage inception` (bolt directory names and `bolt.md` frontmatter read from the work
  tree); `aidlc-git integrate` (branch, worktree and record from `bolt.md` and `requirements.md`); output of the `orca`
  program (paths and branch names parsed from JSON)
- Trust boundaries: file content of the work tree to git pathspecs and `git branch -D`; Orca replies to the filesystem
  path used for removal and polling
- Sinks: `git add`/`git commit` pathspecs (literal pathspecs, argument arrays, no shell), `git branch -D` (after the
  ancestor check against the topic), `orca worktree rm`, the live test creating and removing a real worktree
- Not applicable: network access and credentials

## Loop Overrides

none

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist. Constraints taken from the task: bilingual comments (EN then
RU), argv-only process calls, no attribution text, owned paths limited to the git worktree provider, integrate and
commit commands.
