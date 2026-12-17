---
intent: autonomous-publish-3bf017c1
phase: inception
status: draft
created: 2026-12-15T16:57:58Z
updated: 2026-12-15T16:57:58Z
---

# System Context: autonomous-publish-3bf017c1

## Actors

- **Developer** (Human): raises the intent autonomy level from the terminal (`!`), runs `publish` / `pr merge` at any
  level, merges by hand when the agent stops.
- **Main session** (Agent, coordinator): runs `aidlc-git intent finish`, `aidlc-git publish --intent --confirm` and
  `aidlc-git pr merge --intent --confirm` when the intent level is `autonomous`.
- **Role runs** (Agent): subagents, bolt workers (`AIDLC_ROLE` worker value), verification roles. Never publish or merge.

## Components (inside the boundary)

- **`aidlc-git publish`** (`integrations/specsmd/src/git/commands/publish.ts`, `git/finish/publish-plan.ts`): push of the
  topic branch, MR/PR creation through `pr_tool`.
- **`aidlc-git pr merge`** (new, next to `aidlc-git pr prepare` in `git/commands/pr.ts`): preconditions, CI gate, merge.
- **Suite results** (`<git-common-dir>/aidlc/suite-results/<commit>.json`): passing local suite per commit.
- **`memory-bank/git.yaml`**: `target_branch`, `protected_branches`, `pr_tool`, new `merge_request.require_ci`,
  `merge_request.ci_wait_ms`.
- **Autonomy** (`aidlc-run autonomy get`, `src/autonomy/rules.ts`, `src/autonomy/command-kind.ts`): effective level of
  the intent, decision kind `push-mr`, `aidlc-run decide-allowed`.
- **Hook** (`aidlc-hook pre-tool-use`, rule `human-only` in `src/hook/git-rules.ts`): text guard over Bash lines,
  defense in depth.
- **Tool-level enforcement** (`isWorkerRole` of `src/gate/loop/worker-role.ts`): `publish --confirm` and
  `pr merge --confirm` refuse under a worker role before any side effect.

## External Systems

- **GitHub (`origin`, `gh`)**: Outbound. Push of `refs/heads/<topic>`, `gh pr create`, `gh pr view` / `gh pr checks`
  (state, head SHA, mergeability, checks), `gh pr merge --merge --match-head-commit`. Risk: High (remote write).
- **GitLab (`glab`)**: same shape when `pr_tool: glab`. Risk: Medium (no project use today).

## Data Flows

### Inbound
- MR/PR JSON from `pr_tool` (number, URL, state, base, head ref, head SHA, mergeable state, checks with conclusions).
- Intent `git:` block (`topic_branch`, `target_branch`), intent `autonomy:` level, `git.yaml` keys.

### Outbound
- Push of the topic branch; MR/PR create; MR/PR merge pinned to the head SHA.
- Report to the developer: finished step, failed step and reason, MR/PR URL, merge commit, remaining commands.

## Context Diagram

```mermaid
C4Context
    title System Context - autonomous-publish-3bf017c1
    Person(dev, "Developer", "Raises autonomy, runs ! commands")
    System(main, "Main session", "Coordinator of the intent")
    System(roles, "Role runs", "Subagents, workers, verifiers")
    System(hook, "aidlc-hook", "Rule human-only, push-mr")
    System(git, "aidlc-git publish / pr merge", "Push, MR/PR, merge")
    System(auto, "aidlc-run autonomy", "Effective intent level")
    System_Ext(gh, "GitHub via gh", "Remote, MR/PR, checks")
    Rel(dev, auto, "Raises level to autonomous (!)")
    Rel(main, hook, "Bash line checked")
    Rel(roles, hook, "Bash line denied")
    Rel(hook, auto, "Reads level")
    Rel(main, git, "publish / pr merge --confirm")
    Rel(git, gh, "push, create, checks, merge")
```
