---
id: integration-conflict-on-topic
unit: git-model
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: git-model-integration-44ef99e2
implemented: true
---

# Story: integration-conflict-on-topic

## User Story

**As a** developer whose bolt conflicts with the topic branch at integration
**I want** the conflict resolved on the topic branch after the bolt is complete, finished by one command that writes the
integration merge
**So that** the bolt branch never receives a topic merge and the integration is still one commit with the bolt trailer

## Acceptance Criteria

- [ ] **Given** a complete isolated bolt whose merge into the topic conflicts, **When**
  `aidlc-git integrate --intent <intent-id> --bolt <bolt-id>` runs, **Then** it exits 6, `git status --porcelain` of
  the topic worktree is empty, `HEAD` equals the pre-merge commit, and `bolt/<bolt-id>` and its worktree are kept
- [ ] **Given** that conflict, **When** the output is read, **Then** it lists the conflicting files and the procedure:
  in the topic worktree run `git merge --no-ff --no-commit bolt/<bolt-id>`, resolve, `git add` the files, then run
  `aidlc-git integrate --intent <intent-id> --bolt <bolt-id> --continue`; it contains no instruction to merge the
  topic into the bolt branch
- [ ] **Given** a merge in progress in the topic worktree with `MERGE_HEAD` equal to the tip of `bolt/<bolt-id>` and no
  unmerged paths, **When** `integrate --continue` runs, **Then** it commits the merge with subject
  `merge(<intent-id>): integrate bolt <bolt-id>` and the trailers `Bolt: <bolt-id>` and `Intent: <intent-id>`, the topic
  gains exactly one first-parent commit, the bolt worktree and branch are removed, and it exits 0
- [ ] **Given** `integrate --continue` with no merge in progress, with `MERGE_HEAD` different from the tip of
  `bolt/<bolt-id>`, or with unmerged paths, **When** it runs, **Then** it exits 3 naming the reason (and the unmerged
  paths), and nothing is committed or removed
- [ ] **Given** a bolt whose gate `phase` is not `complete` or `aborted`, **When** `integrate` or
  `integrate --continue` runs, **Then** it exits 3 saying that conflicts are resolved after the bolt is complete, and
  the merge in progress, if any, is left untouched
- [ ] **Given** the resolution added files outside the bolt's changes, **When** `integrate --continue` commits, **Then**
  the message body lists the paths of the merge result against the first parent and passes the commit rules of
  `memory-bank/git.yaml`

## Technical Notes

- Conflict path today: `mergeBranch` aborts and `integrate` returns `GIT_EXIT.CONFLICT`
  (`integrations/specsmd/src/git/commands/integrate.ts:129-183`, `:567-575`); add the procedure text and the
  `--continue` option to `createIntegrateCommand` (`integrate.ts:679-722`).
- `--continue` checks: `git rev-parse -q --verify MERGE_HEAD`, `git diff --name-only --diff-filter=U`, tip of
  `refs/heads/bolt/<bolt-id>`; commit with the generated message through a private message file (`withPrivateFiles`,
  `src/git/commands/commit-files.ts`), then removal as in the normal path (`removeWork`, `integrate.ts:362-380`).
- The old procedure that merges the topic into the work branch is in `docs/en/git/workflow.md` section 6.5; the docs
  are rewritten by `methodology-docs`.
- The guard that denies merges into bolt branches is in `upstream-sync-policy`.

## Dependencies

### Requires
- single-merge-integration
- upstream-sync-policy

### Enables
- None

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Developer committed the manual merge with plain `git commit` (no trailer) | Re-run of `integrate` exits 3: branch is an ancestor but no trailer merge exists; message tells to reset the merge commit and use `--continue` |
| Resolution needs code changes that break tests | Out of the tool's scope; the developer verifies on the topic branch before `--continue` |
| `--continue` for a session bolt | Exit 2: session bolts have no merge |
| Topic worktree has unrelated uncommitted changes besides the merge | Exit 3 listing them; nothing committed |

## Out of Scope

- Automatic conflict resolution
- Re-running the verify loop of the bolt after the resolution
