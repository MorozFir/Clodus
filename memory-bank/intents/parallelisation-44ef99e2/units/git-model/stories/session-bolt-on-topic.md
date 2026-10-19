---
id: session-bolt-on-topic
unit: git-model
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: git-model-branches-44ef99e2
implemented: true
---

# Story: session-bolt-on-topic

## User Story

**As a** developer running one bolt at a time in the coordinator session
**I want** the bolt to run directly on the topic branch when `bolt_branches` is `when-isolated`
**So that** a sequential bolt creates no branch, no worktree and no merge commit, while the gate keeps a stable base

## Acceptance Criteria

- [ ] **Given** `bolt_branches: when-isolated`, the topic worktree on `topic_branch` and a planned bolt `<bolt-id>` on
  the topic tip, **When** `aidlc-git bolt start <bolt-id>` runs there without `--isolated`, **Then** it exits 0, the
  output of `git for-each-ref refs/heads` and `git worktree list --porcelain` is unchanged, and `bolt.md` in the topic
  worktree has the `git:` block
  `{schema: aidlc-git-state/v2, provider: null, branch: <topic_branch>, worktree: <topic_worktree>, base_commit: <topic HEAD before the call>}`
- [ ] **Given** a started session bolt, **When** `aidlc-gate init --bolt <bolt-id>` runs in the topic worktree, **Then**
  it succeeds and the loop base equals the recorded `base_commit`; **Given** later commits on the topic branch, **When**
  the gate computes changed lines, **Then** they are those of `base_commit..HEAD`
- [ ] **Given** a started session bolt, **When** `aidlc-git commit --intent <intent-id> --bolt <bolt-id> --stage <stage> --summary <text>`
  runs on the topic branch, **Then** it exits 0 and commits on the topic branch; **When** the stage is `complete`,
  **Then** the commit message ends with the trailers `Bolt: <bolt-id>` and `Intent: <intent-id>`
  (`git interpret-trailers --parse` prints both)
- [ ] **Given** a worktree whose checked-out branch is not `topic_branch`, **When** `bolt start <bolt-id>` runs without
  `--isolated` and `bolt_branches` is `when-isolated`, **Then** it exits 3 with a message that names `--isolated` and
  the topic worktree, and writes nothing
- [ ] **Given** another bolt of the same intent started as a session bolt whose `status` in `bolt.md` is not
  `complete`, **When** `bolt start <other-bolt-id>` runs without `--isolated`, **Then** it exits 3 naming the active
  session bolt and suggesting `--isolated`
- [ ] **Given** a session bolt that is already started (`git.branch` recorded and `status` not `complete`), **When**
  `bolt start <bolt-id>` runs again, **Then** it exits 3 "already started" and the block is unchanged

## Technical Notes

- `runBoltStart` (`integrations/specsmd/src/git/commands/start.ts:310-441`): add the session path before
  `ProviderSession.open` (`start.ts:410`); `base_commit` = `git rev-parse refs/heads/<topic>`; the block is written in
  the current (topic) tree; the `branch-created` event is not written for a session bolt.
- Gate init reads `git.base_commit` and `git.branch` (`src/gate/loop/commands-lifecycle.ts:80-133`): with
  `branch = topic_branch` and `HEAD` on the topic branch the existing checks pass unchanged.
- Completion commit: `renderBoltCompletionMessage` (`src/git/messages/templates.ts:112`) gets the two trailers; the
  commit command is `src/git/commands/commit.ts:263-330`. Trailers must pass `assertValidMessage` and the forbidden
  patterns of `memory-bank/git.yaml`.
- Session vs isolated is decided from the record: `git.branch` equal to the intent's `topic_branch` means session.
- Integration while a session bolt is in a verify loop is refused in `single-merge-integration` (the merge would move
  the topic `HEAD` under the loop); `integrate` of a session bolt itself is a no-op defined there.

## Dependencies

### Requires
- intent-start-on-current-branch
- short-bolt-branches

### Enables
- integration-state-from-git
- single-merge-integration

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Topic worktree has uncommitted changes at `bolt start` | Allowed; `base_commit` is the committed `HEAD` |
| Session bolt and an isolated bolt of the same intent at the same time | Allowed; integration of the isolated bolt waits (see `single-merge-integration`) |
| `requires_bolts` not integrated | Exit 3 as for isolated bolts (`integration-state-from-git`) |
| `bolt_branches: always` without `--isolated` | Isolated path, never a session bolt |

## Out of Scope

- Choosing between session and isolated execution (`bolt-execution` scheduler)
- Changes to the gate lock or changed-lines computation
