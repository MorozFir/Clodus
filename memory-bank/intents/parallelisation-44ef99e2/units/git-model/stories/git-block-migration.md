---
id: git-block-migration
unit: git-model
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: git-model-migration-44ef99e2
implemented: true
---

# Story: git-block-migration

> Scope change 2026-10-20 (developer decision, FR-15): no `aidlc-git migrate` command. The conversion is a one-off
> script kept only in the bolt directory, `memory-bank/bolts/git-model-migration-44ef99e2/scripts/convert-git-blocks.mjs`,
> run once by the coordinator on the topic branch after the bolt is integrated (and again after each later
> integration of an old-tooling bolt). The script is not part of the toolkit and has no locked tests; the criteria
> below are manual checks, made on fixture repositories and on a temporary clone of this repository.

## User Story

**As a** developer of this repository with intents started under the old git model
**I want** a one-off idempotent conversion script with a dry run that converts every `git:` block to the new schema
and gives blocks to legacy intents and bolts
**So that** all tools read one schema and `status` reports every historical bolt consistently from git

## Acceptance Criteria

- [ ] **Given** a fixture repository with old blocks in `memory-bank/intents/*/requirements.md` and
  `memory-bank/bolts/*/bolt.md`, **When** the script runs with `--dry-run`, **Then** it exits 0, prints for each file
  that would change the keys removed and added, and `git status --porcelain` is empty afterwards
- [ ] **Given** a `requirements.md` block with `topic_branch`, `base_branch`, `topic_worktree`, `provider` and any of
  `inception_branch`, `inception_worktree`, `inception_provider`, `inception_integrated_commit`, `operations_branch`,
  `operations_worktree`, `operations_provider`, `operations_integrated_commit`, **When** the script runs, **Then** the
  block is `{schema: aidlc-git-state/v2, topic_branch, target_branch: <old base_branch>, topic_worktree, provider}`
  (keys absent before stay absent) and the other frontmatter keys and the body are byte-identical
- [ ] **Given** a `bolt.md` block with `provider`, `branch`, `worktree`, `base_commit`, `integrated_commit` and
  optionally `work_branch`, **When** the script runs, **Then** the block is
  `{schema: aidlc-git-state/v2, provider, branch, worktree, base_commit}` and the rest of the file is byte-identical
- [ ] **Given** an intent `requirements.md` without a `git:` block, or a `bolt.md` with `status: complete` that has no
  `git:` block, **When** the script runs, **Then** the intent gets
  `{schema: aidlc-git-state/v2, topic_branch: null, target_branch: <project target_branch>, topic_worktree: null}` and
  the bolt gets `{schema: aidlc-git-state/v2, provider: null, branch: null, worktree: null, base_commit: null}`;
  a planned bolt that was never started gets no block
- [ ] **Given** a bolt whose old `integrated_commit` differs from the integration commit derived from git (trailer or
  historical `merge(<intent-id>): integrate bolt <bolt-id>` subject reachable from `HEAD`), or a recorded old work
  branch of a complete bolt that exists locally and is not an ancestor of `HEAD`, **When** the script runs, **Then** it
  exits 3 listing each such bolt or branch, and no file is written
- [ ] **Given** a converted tree, **When** the script runs again, **Then** it exits 0 with "0 files changed" and every
  file is byte-identical; **When** it runs with `--dry-run`, **Then** it lists no file
- [ ] **Given** a temporary clone of this repository after `git-model-integration-44ef99e2` is integrated, **When** the
  script and then `aidlc-git status` run on the topic branch, **Then** `status` exits 0 without warnings and reports
  each historical bolt once, every bolt with `status: complete` as `integrated` with `merge_commit` equal to its
  `integrate bolt <bolt-id>` merge, and no entry with state `legacy`
- [ ] **Given** `memory-bank` files with uncommitted changes among the files to convert, **When** the script runs
  without `--dry-run`, **Then** it exits 3 naming them and writes nothing

## Technical Notes

- The script lives in the bolt directory, not under `integrations/`, and is not registered in any CLI. It reuses the
  built modules of `integrations/specsmd/dist` (byte-preserving frontmatter writer, integration history), so the
  package must be built first (`npm ci`).
- It writes the current tree only and does not commit; the coordinator commits the result on the topic branch.
- Integration lookup from `integration-state-from-git`; observed data on 2026-10-19: 80 directories under
  `memory-bank/bolts/` of earlier intents, 80 merges with subject `... integrate bolt <bolt-id>` matching them one to
  one; intents without a block: `gate-test-scan-each`, `gate-upstream-relock`, `model-selection`, `researcher-agent`,
  `verification-agents`.
- Old blocks: see `memory-bank/intents/gate-stability-scope-e4146226/requirements.md` (all stage keys) and
  `memory-bank/intents/git-workflow-87d7fac1/requirements.md` (no `topic_worktree`).
- Topic branch names are not derived for legacy intents (rule R1: no id or branch is parsed from history subjects or
  names); `topic_branch: null` marks a finished intent without a recorded topic.

## Dependencies

### Requires
- integration-state-from-git
- remove-stage-branches
- configurable-target-branch

### Enables
- legacy-path-removal

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Block already `aidlc-git-state/v2` with extra unknown keys | Left unchanged; reported as a warning in the dry run |
| `requirements.md` with a block but an empty `base_branch` | `target_branch` set to the project `target_branch` |
| Frontmatter that cannot be parsed | Exit 3 naming the file; nothing written |
| `bolt.md` is a symbolic link | Exit 3 naming the file; nothing written |
| Complete bolt with no derivable integration and no old `integrated_commit` | Converted; listed in the output as "not integrated" |
| Intent of the current topic branch (this intent, v1 block with `inception_branch: null`) | Converted like the others |

## Out of Scope

- An `aidlc-git migrate` command or any conversion code under `integrations/`
- Rewriting history to add trailers to historical merges
- Migration of `memory-bank/git.yaml` keys (read alias in `configurable-target-branch`, file updated by
  `methodology-docs`)
- Conversion of files in other worktrees or on other branches
