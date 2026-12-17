---
id: inception-operations-git-skills
unit: methodology-docs
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: methodology-docs-rules-44ef99e2
implemented: true
---

# Story: inception-operations-git-skills

## User Story

**As a** developer who starts an intent on my own branch
**I want** the inception, operations and master skills to commit on the topic branch and start the intent with
`aidlc-git intent start`
**So that** an intent creates no stage branch and the skills match the behavior of `aidlc-git`

## Acceptance Criteria

- [ ] **Given** `intent-create.md`, **When** a new intent is created, **Then** the skill asks the developer for the
  autonomy level of this intent (options `supervised`, `assisted`, `autonomous`; recommended option = the project
  default from `aidlc-run autonomy get --project`) and records the answer with
  `aidlc-run autonomy set --intent <intent-id> --level <level> --set-by "<developer>"` before requirements are gathered
- [ ] **Given** `intent-create.md` step 0 (`:156-164`), **When** a new intent is created, **Then** the step runs
  `aidlc-git intent start --intent <intent-id>` in the coordinator terminal, passes `--type`/`--name` only when the
  checked-out branch is protected and `--target <branch>` only to override the project target, creates the artifacts in
  the current checkout, and no longer mentions `topic start`, an inception branch or an inception worktree
- [ ] **Given** the commit steps of `requirements.md` (`:202-208`), `units.md` (`:236-239`), `story-create.md`
  (`:270-273`), `bolt-plan.md` (`:344-361`) and `review.md` (`:209-224`), **When** they are followed, **Then** the
  artifacts are committed on the topic branch with the command form defined by `git-model/remove-stage-branches`,
  `review.md` has no `aidlc-git integrate --stage inception` step, and `bolt-plan.md` has no separate plain commit of
  `memory-bank/bolts` when the stage commit covers it
- [ ] **Given** `bolt-plan.md`, **When** bolts are planned, **Then** every bolt gets `requires_bolts`, `enables_bolts` and
  `owned_paths`, and the skill runs `aidlc-run plan --intent <intent-id>` before the inception review and stops on a
  reported cycle or `owned_paths` overlap between bolts that can run in the same wave
- [ ] **Given** `operations/build.md` (`:43-51`), **When** the operations stage starts, **Then** it runs on the topic
  branch without `aidlc-git stage start` and without an operations worktree
- [ ] **Given** `master/analyze-context.md` (`:75-81`, `:199`) and `master/route-request.md` (`:41-47`, `:96`), **When**
  the location of the work is reported, **Then** they report topic branch, target branch, `bolt/<bolt-id>` branches,
  worktrees and integration state from `aidlc-git status --json`, and route the developer to the coordinator terminal
  of the topic branch, not to a stage worktree
- [ ] **Given** the sentences "An intent without a `git:` block ... has no inception branch" and "legacy (no git block)",
  **When** `git-model/legacy-path-removal` is in place, **Then** they are replaced by one instruction: run
  `aidlc-git migrate --dry-run`, then `aidlc-git migrate`, or `aidlc-git intent start` for a new intent
- [ ] **Given** the changed tree, **When**
  `grep -rnE "topic start|stage start|--inception--|--operations--|inception branch|operations branch|inception worktree|operations worktree|stage branch" .specsmd/aidlc .claude`
  runs, **Then** it prints nothing, and every `aidlc-git` and `aidlc-run` command written in these skills exists in the
  `--help` output of that CLI

## Technical Notes

- Files: `.specsmd/aidlc/skills/inception/{intent-create,requirements,units,story-create,bolt-plan,review}.md`,
  `.specsmd/aidlc/skills/operations/build.md`, `.specsmd/aidlc/skills/master/{analyze-context,route-request}.md`;
  `.specsmd/aidlc/templates/construction/bolt-template.md:40-90` gains `owned_paths` next to
  `requires_bolts`/`enables_bolts`.
- The `git:` block fields named in the skills follow the new schema of `git-model/intent-start-on-current-branch`
  (`topic_branch`, `target_branch`, `topic_worktree`; no `inception_branch`/`operations_branch`).
- `inception-agent.md`, `operations-agent.md` and the operations skills `deploy`, `verify`, `monitor` have no git
  references today; check them with the grep above.

## Dependencies

### Requires
- git-model/intent-start-on-current-branch, configurable-target-branch, remove-stage-branches, legacy-path-removal,
  git-block-migration
- bolt-execution/bolt-dag-plan, owned-paths-overlap

### Enables
- git-model-guide

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Coordinator terminal on `dev` or `main` | Skill passes `--type`/`--name`; the tool creates `<type>/<name>` from it |
| Requested target equals the topic branch | Skill shows the refusal of `intent start` and asks for another target |
| Intent already started (`git:` block present) | Skill skips `intent start` and keeps the block unchanged |
| Nothing to commit at a commit step | Skill skips the commit and continues |
| `aidlc-run plan` reports overlap | Bolts are re-planned (dependency or narrower `owned_paths`) before review |

## Out of Scope

- Construction skills and bolt types (coordinator-loop-skill)
- Release and hotfix flow beyond the target setting
- Code of `aidlc-git` and `aidlc-run`
