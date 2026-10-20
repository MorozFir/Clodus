---
id: upstream-sync-policy
unit: git-model
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: git-model-integration-44ef99e2
implemented: true
---

# Story: upstream-sync-policy

## User Story

**As a** developer keeping the topic branch current with its target
**I want** `aidlc-git sync --intent <intent-id>` to merge the target into the topic branch only when no bolt of the
intent is in a verify loop, and bolt branches never to receive merges
**So that** the `base_commit` and the test lock of a running verified bolt never move

## Acceptance Criteria

- [ ] **Given** the topic worktree clean, no bolt of the intent with a started verify loop, and
  `<remote>/<target_branch>` holding commits that the topic lacks, **When**
  `aidlc-git sync --intent <intent-id>` runs in the topic worktree, **Then** it fetches the remote, adds one `--no-ff`
  merge commit with subject `merge(<intent-id>): merge <target_branch> into <topic_branch>` whose second parent is
  `<remote>/<target_branch>`, and exits 0
- [ ] **Given** a topic branch that already contains `<remote>/<target_branch>`, **When** `sync` runs, **Then** it exits
  0 with "up to date" and adds no commit
- [ ] **Given** a bolt of the intent whose `memory-bank/bolts/<bolt-id>/verification/state.json` has a `phase` other
  than `complete` or `aborted`, read from the topic worktree or from the recorded worktree of the bolt, **When** `sync`
  runs, **Then** it exits 3, the message names each such bolt with its phase and says that a verify loop needs a
  stable `base_commit` and test lock, and the topic `HEAD` is unchanged
- [ ] **Given** an isolated bolt of the intent whose `bolt/<bolt-id>` is not integrated and whose verify loop has
  started (`state.json` exists), **When** `sync` runs, **Then** it exits 3 naming the bolt, and nothing is merged
- [ ] **Given** a merge conflict between the topic and the target, **When** `sync` runs, **Then** the merge is aborted,
  `git status --porcelain` of the topic worktree is empty, `HEAD` equals the pre-merge commit, the conflicting files
  are listed, and the exit code is 6
- [ ] **Given** a dirty topic worktree, a current branch other than `topic_branch`, or a fetch failure, **When** `sync`
  runs, **Then** it exits 3, 3 and 5 respectively and nothing is merged; with `--no-fetch` the existing
  `refs/remotes/<remote>/<target_branch>` is used without a fetch
- [ ] **Given** a successful `sync`, **When** every `bolt/<bolt-id>` branch of the intent is compared with its value
  before the call, **Then** none changed
- [ ] **Given** the Bash guard and a worktree on a branch classified `bolt`, **When** a hook input runs
  `git merge <any-ref>` or `git pull`, **Then** it is denied with a message that bolt branches receive no merges and
  conflicts are resolved on the topic branch after the bolt is complete
- [ ] **Given** a bolt whose verify loop is `complete` but whose isolated branch is not yet integrated, **When** `aidlc-git sync --intent <id>` runs, **Then** sync is allowed; only a bolt with an active verify loop (phase not `complete` or `aborted`) refuses sync (CP3 decision 10; supersedes any criterion of this story that refuses sync for a complete but unintegrated bolt)

## Technical Notes

- New command registered in `integrations/specsmd/src/git/cli.ts:190-201`; option pattern of `--no-fetch` as in
  `src/git/commands/pr.ts` and `fetchRemote` (`src/git/fetch.ts`).
- Merge and abort logic can reuse `mergeBranch` (`src/git/commands/integrate.ts:129-183`) and `assertClean`
  (`integrate.ts:98-115`); message rendering through `src/git/messages/templates.ts` and the commit rules.
- Target: intent `git.target_branch`, fallback to project `target_branch` (`configurable-target-branch`).
- Gate state: `src/gate/loop/paths.ts:46` (`statePath`), phases `src/gate/loop/types.ts:10-28`. Bolts of the intent are
  enumerated from `bolt.md` files (`intent` key), never from branch names; integration via
  `integration-state-from-git`.
- Guard: rule `protected-branch` region (`src/hook/git-rules.ts:1653-1700`) shows the merge/pull handling to extend
  for the `bolt` kind; the current branch is read as for `protectedProblem`.
- The existing "merge dev into topic" commits of earlier intents had the same subject form.

## Dependencies

### Requires
- configurable-target-branch
- integration-state-from-git

### Enables
- integration-conflict-on-topic

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| A bolt loop `aborted` and its branch not integrated | Refused only if the bolt branch is unintegrated with a started loop (criterion 4) |
| `state.json` unreadable or invalid JSON | Exit 3 naming the file (fail closed) |
| Recorded bolt worktree removed but branch present | `state.json` read from the branch tip (`git show bolt/<id>:<path>`) |
| Session bolt complete, isolated bolts all integrated | `sync` proceeds |
| Target branch is a local-only branch | `--no-fetch` merges `refs/heads/<target>`; without it, exit 3 naming the missing remote branch |

## Out of Scope

- Automatic sync scheduling by the coordinator
- Rebase-based sync (forbidden: integration stays merge-based)
