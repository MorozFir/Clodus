---
id: single-merge-integration
unit: git-model
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: git-model-integration-44ef99e2
implemented: true
---

# Story: single-merge-integration

## User Story

**As a** coordinator integrating a finished isolated bolt
**I want** `aidlc-git integrate` to add exactly one `--no-ff` merge commit that names the bolt in a trailer
**So that** the topic history has no record commits and the integration is identified by git itself

## Acceptance Criteria

- [ ] **Given** a complete isolated bolt on `bolt/<bolt-id>` with changes against the topic and clean bolt and topic
  worktrees, **When** `aidlc-git integrate --intent <intent-id> --bolt <bolt-id>` runs in the topic worktree, **Then**
  it exits 0, `git rev-list --first-parent --count <pre>..HEAD` on the topic branch is 1, `HEAD` has two parents and
  its second parent is the former tip of `bolt/<bolt-id>`
- [ ] **Given** that merge commit, **When** `git log -1 --format=%s` and `git interpret-trailers --parse` read it,
  **Then** the subject is `merge(<intent-id>): integrate bolt <bolt-id>` and the trailers are exactly
  `Bolt: <bolt-id>` and `Intent: <intent-id>`
- [ ] **Given** a successful integration, **When** the topic worktree is inspected, **Then** `git status --porcelain`
  is empty, `bolt.md` at the topic tip has no `integrated_commit` key, and no `bolt-integrated` row was appended to any
  log
- [ ] **Given** a successful integration, **When** the result is read, **Then** the bolt worktree is removed through its
  provider, `refs/heads/bolt/<bolt-id>` is deleted, the result has `merge_commit` and `removed: true`, and it has no
  `record_commit` or `integrated_commit` field
- [ ] **Given** a removal that fails after the merge, **When** `integrate` is run again, **Then** it finds the merge
  commit with trailer `Bolt: <bolt-id>` reachable from the topic, adds no commit, finishes the removal and exits 0
- [ ] **Given** a dirty topic or bolt worktree, or a bolt branch without changes against the topic, **When**
  `integrate` runs, **Then** it exits 3 and the topic `HEAD` is unchanged
- [ ] **Given** the bolt's `memory-bank/bolts/<bolt-id>/verification/state.json` with a `phase` other than `complete`
  or `aborted`, or a session bolt of the same intent on the topic branch in such a phase, **When** `integrate` runs,
  **Then** it exits 3 naming the bolt and its phase, and nothing is merged
- [ ] **Given** a session bolt (`git.branch` equal to `topic_branch`) with `status: complete`, **When** `integrate`
  runs, **Then** it exits 0, the topic `HEAD` is unchanged, and the result has `mode: session` and
  `merge_commit: null`; **Given** such a bolt with another `status`, **Then** it exits 3 "bolt is not complete"

## Technical Notes

- `integrate` (`integrations/specsmd/src/git/commands/integrate.ts:413-649`): drop `recordIntegration`
  (`:207-282`), `assertRecordCommitted` (`:310-330`), `assertRecordReachable` (`:332-360`), the record message
  (`renderIntegrationRecordMessage`, `src/git/messages/templates.ts:150`) and `withDocsType` (`integrate.ts:50-61`).
  `rollback` (`:284-308`) shrinks to resetting the merge when the post-merge ancestor check fails.
- Message: `renderIntegrationMessage` (`templates.ts:138`, subject at `:94`) appends the trailers; validated with the
  commit rules (`assertGeneratedMergeRequest`).
- Already-integrated detection (`recordedIntegration`, `src/git/commands/integrate-resolve.ts:169-200`) is replaced by
  the trailer lookup of `integration-state-from-git`.
- Gate phases: `PHASES`/`FINAL_PHASES` (`src/gate/loop/types.ts:10-28`); state file
  `memory-bank/bolts/<bolt-id>/verification/state.json` (`src/gate/loop/paths.ts:46`), read from the bolt worktree
  and from the topic worktree.
- `bolt_integration: pr` keeps printing the MR/PR text (`integrate.ts:473-513`).

## Dependencies

### Requires
- short-bolt-branches
- session-bolt-on-topic

### Enables
- integration-state-from-git
- integration-conflict-on-topic

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Bolt branch already an ancestor of the topic without a trailer merge | Exit 3: no integration merge found; branch and worktree kept |
| Bolt with no `verification/state.json` (simple bolt type) | Gate check skipped; integration proceeds |
| `integrate` run from the bolt worktree | Exit 3 (as today, `integrate.ts:456-460`) |
| Bolt of another intent passed with `--intent` | Exit 3 naming the owning intent |
| Two integrations in a row of independent bolts | Two merge commits, one per bolt, no other commits |

## Out of Scope

- Conflict handling (`integration-conflict-on-topic`)
- Derived integration state in `status`, `bolt start` and `intent finish` (`integration-state-from-git`)
- `bolt_integration: pr` mode behavior
