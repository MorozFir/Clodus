---
id: memory-practice-pointers
unit: methodology-docs
intent: parallelisation-44ef99e2
status: complete
priority: should
created: 2026-10-19T18:15:00.000Z
assigned_bolt: methodology-docs-guide-44ef99e2
implemented: true
---

# Story: memory-practice-pointers

## User Story

**As a** developer whose working practice was kept in personal memory files
**I want** those files reduced to pointers to the documentation and the settings that now carry the practice
**So that** the approval policy and the orchestration practice have one source, the project settings, and memory no
longer duplicates or contradicts them

## Acceptance Criteria

- [ ] **Given** the memory directory `~/.claude/projects/-home-morozfir-orca-Clodus/memory/`, **When** the story is done,
  **Then** `git-workflow-full-automation.md`, `gate-test-scan-each-full-automation.md`,
  `model-selection-full-automation.md`, `researcher-agent-full-automation.md` and `procedural-approvals-delegated.md` are
  each either deleted or reduced to a pointer of at most 5 body lines that names the autonomy setting
  (`memory-bank/autonomy.yaml`, intent override `autonomy:`) and `docs/en/execution/human-interface.md`, and none of them
  contains an approval rule ("approve ... by recommendation", "ask only ...", `--approved-by`)
- [ ] **Given** the approval preferences recorded in these files, **When** the developer is asked at the bolt checkpoint,
  **Then** the chosen project level is stored in `memory-bank/autonomy.yaml` (recommendation: `assisted`, from
  `procedural-approvals-delegated.md`; `autonomous` as an intent override for full-automation runs), and the pointer
  states where the level is set, not the level rules
- [ ] **Given** `orchestration-sonnet-workers.md`, **When** it is read, **Then** it is a pointer to
  `docs/en/execution/guide.md` (backends, loop, cleanup) and to the model settings (`memory-bank/model-selection.yaml`,
  per-role models), and it no longer contains Orca command sequences (`worker-start`, `worker-release`, `terminal send`,
  `terminal read`, `readlink /proc`) or a branch form with `--construction--`
- [ ] **Given** the practice rules listed in Technical Notes, **When** each is looked up in its target, **Then** it is
  found in the named doc section or settings key, or the bolt artifacts record it as obsolete with the reason; a rule
  with neither is not removed from memory
- [ ] **Given** the project history files (`researcher-agent-followups.md`, `model-config-schema-paused.md`,
  `gate-upstream-relock-intent.md`, `gate-stability-scope-intent.md`, `gate-stability-pitfalls.md`), **When** they are
  compared with the version before the change, **Then** their facts (dates, commits, findings, gate pitfalls) are kept and
  only "How to apply" clauses about automation, Orca messaging and branch merging are replaced by pointers; the rule
  "never merge the topic branch into a bolt branch after CP-B" points to the sync policy section of
  `docs/en/git/workflow.md`
- [ ] **Given** `MEMORY.md`, **When** it is read, **Then** every line links an existing file, no line description states
  an approval policy, and one line points to the execution guide, the human interface page, the git workflow page and the
  settings files `memory-bank/execution.yaml`, `memory-bank/autonomy.yaml`, `memory-bank/git.yaml`
- [ ] **Given** the change set of this story, **When** `git status` of the repository is read, **Then** the only repository file
  changed is `memory-bank/autonomy.yaml` (the memory directory is outside the repository), the memory files stay in
  English, and the list of files to delete or rewrite was shown to the developer before writing

## Technical Notes

Mapping of practice rules to their new place (source file -> target):

| Rule | Source | Target |
|------|--------|--------|
| Approve CPs/dispositions by recommendation, ask only push/MR, spec-wrong, abort, scope | `*-full-automation.md` | `autonomy.yaml` level `autonomous`; `execution/human-interface.md` level table |
| Approve procedural conflicts, report after | `procedural-approvals-delegated.md` | level `assisted` |
| Parallel bolts in workers, one worktree per bolt | `orchestration-sonnet-workers.md` | `execution/guide.md` loop and backends |
| Code and tests on a given model | `orchestration-sonnet-workers.md` | `model-selection.yaml` roles; `model-selection/guide.md` |
| Release worker, remove worktree and merged branch after merge | `orchestration-sonnet-workers.md`, `gate-test-scan-each-full-automation.md` | `aidlc-run cleanup`; `execution/guide.md` |
| Worker blocked on a permission prompt | `orchestration-sonnet-workers.md` | permission profile and escalation; `execution/guide.md` |
| Unread questions, stale `coordinator_handle`, `reply` not waking a worker, background watcher | `model-selection-full-automation.md`, `researcher-agent-followups.md` | `aidlc-run inbox/answer`, notification; `execution/human-interface.md` |
| At most 2 verifiers, memory check, test flock, `--maxWorkers=2` | `model-selection-full-automation.md`, `gate-test-scan-each-full-automation.md` | `execution.yaml` limits; `execution/configuration.md` |
| Push and `gh pr create` are human-only | `model-selection-full-automation.md` | `execution/human-interface.md`; CLAUDE.md section 3 |
| No topic merge into a bolt branch during the verify loop | `gate-stability-pitfalls.md` | sync policy; `git/workflow.md` |

- Memory files of other project keys (`-tmp-claude-1000-...-scratchpad-*`) are test artifacts and are not touched.
- The edit is done by the coordinator session in the developer's home directory; workers do not write there.

## Dependencies

### Requires
- parallel-execution-guide, git-model-guide, coordinator-loop-skill
- human-interface/autonomy-level-setting, decision-kind-rules
- bolt-execution/execution-limits, loop-state-resume

### Enables
- None

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| A memory file was changed by another session after this story was planned | Current content is read again; new facts are kept, only practice rules are replaced |
| A rule has no target (Should requirement not delivered) | Rule stays in memory and is listed in the bolt artifacts as open |
| Developer declines deletion of a file | File is reduced to a pointer instead |
| `execution-limits` not delivered | Limits rules stay in memory with a pointer to the open requirement |

## Out of Scope

- Memory content about closed intents beyond practice rules
- Files in the repository (other stories)
- Memory directories of other projects or test sessions
