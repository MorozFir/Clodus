---
git:
  schema: aidlc-git-state/v2
  topic_branch: feature/autonomous-publish
  target_branch: dev
  topic_worktree: /home/morozfir/orca/workspaces/Clodus/dev
intent: autonomous-publish-3bf017c1
phase: inception
status: inception-complete
created: 2026-12-15T16:52:10Z
updated: 2026-12-15T17:05:29Z
autonomy: autonomous
---

# Requirements: Autonomous Publish

## Intent Overview

At autonomy level `autonomous` the main session of the intent pushes the topic branch, creates the MR/PR of the intent
to its target branch and merges that MR/PR after the local suite passed on the pushed commit and the CI checks of the
MR/PR are green (or are not required by configuration). Today push and MR/PR creation are human-only (rule `human-only`
of the hook, decision kind `push-mr`, CLAUDE.md section 3) and no command merges an MR/PR.

Type: Enhancement. In scope: `aidlc-git publish --intent`, a new command `aidlc-git pr merge --intent`, the hook rule
`human-only`, the autonomy rules of decision kind `push-mr`, `memory-bank/git.yaml` keys, the construction completion
step, CLAUDE.md section 3 and the en/ru documentation. Out of scope: `publish --release` / `publish --hotfix` and any
MR/PR into `main` (stay human-only at every level), deletion of the remote topic branch, update of the local target
branch, recording of the MR/PR state in `memory-bank/`, automatic repair after a failure, adding a CI workflow.

## Business Goals

| Goal | Success Metric | Priority |
|------|----------------|----------|
| Deliver an intent to its target branch without a human step at level `autonomous` | `intent finish` -> `publish --confirm` -> `pr merge --confirm` runs end to end from the main session without a `!` command | Must |
| Keep the human gate everywhere else | at `supervised` / `assisted`, for role runs, for release/hotfix and for targets in `main` the hook denies the same commands as today | Must |
| Never merge an unverified commit | merge is pinned to the commit with a passing local suite result and green (or not required) CI | Must |

---

## Functional Requirements

### FR-1: Autonomous publish of an intent
- **Description**: The hook allows `aidlc-git publish --intent <intent-id> --confirm` from the main session when the
  effective autonomy level of `<intent-id>` (`aidlc-run autonomy get --intent`) is `autonomous` and the target branch
  of the intent is allowed (FR-4). In every other case the hook denies it exactly as today.
- **Acceptance Criteria**:
  - level `autonomous`, main session, target `dev` -> allowed; the command pushes the topic branch and creates the MR/PR.
  - level `supervised` or `assisted` -> denied with the current `human-only` message.
  - a role run (subagent, bolt worker, verification role; `agentId` present) -> denied at every level.
  - `publish --release` and `publish --hotfix` -> denied for the agent at every level.
  - an `--intent` value that cannot be read statically (variable, substitution) -> denied.
- **Priority**: Must

### FR-2: MR/PR merge command
- **Description**: New command `aidlc-git pr merge --intent <intent-id> [--confirm]`. Without `--confirm` it prints the
  checks and the exact `pr_tool` command and has no side effects. With `--confirm` it checks the preconditions in order
  and then runs `gh pr merge <number> --merge --match-head-commit <sha>` (`glab mr merge` equivalent for `glab`).
  Preconditions:
  1. exactly one open MR/PR from the topic branch to the target branch of the intent exists;
  2. its head commit equals the local topic tip and the remote topic branch tip (`<sha>`);
  3. a passing local suite result exists for `<sha>` (`<git-common-dir>/aidlc/suite-results/<sha>.json`); when it is
     missing the command refuses and names `aidlc-git intent finish` / the suite command;
  4. the MR/PR is mergeable without conflicts with the target branch;
  5. CI gate of FR-3 is satisfied.
- **Acceptance Criteria**:
  - all preconditions hold -> merge commit on the remote target branch, exit code 0, output names the MR/PR URL and the
    merge commit.
  - each failed precondition -> non-zero exit, no merge, output names the failed precondition.
  - the merge style is always a merge commit (consistent with `merge_strategy: no-ff`); no squash, no rebase.
  - flags `--admin`, `--auto`, `--squash`, `--rebase` are never passed; branch protection of the remote is not bypassed.
- **Priority**: Must

### FR-3: CI gate configured in git.yaml
- **Description**: New keys under `merge_request:` of `memory-bank/git.yaml`: `require_ci` (boolean, default `true`)
  and `ci_wait_ms` (default 1800000). `pr merge` reads the checks of the MR/PR head commit through `pr_tool`.
- **Acceptance Criteria**:
  - any check failed, cancelled or timed out -> stop, no merge.
  - checks pending -> wait with polling until they finish or `ci_wait_ms` elapses; elapsed -> stop, no merge.
  - no checks and `require_ci: true` -> stop, no merge, message names the key.
  - no checks and `require_ci: false` -> the local suite result of FR-2 is sufficient.
  - all checks passed -> gate satisfied.
  - this project sets `require_ci: false` (no `.github/workflows`).
- **Priority**: Must

### FR-4: Allowed targets
- **Description**: Autonomous publish and merge are allowed only when the target branch of the intent is not a protected
  branch other than `target_branch` of `memory-bank/git.yaml` (with `protected_branches: [main, dev]` and
  `target_branch: dev`: `main` is refused, `dev` and non-protected branches are allowed).
- **Acceptance Criteria**: intent with `--target main` at level `autonomous` -> publish and merge denied for the agent;
  the developer can still run them with `!`.
- **Priority**: Must

### FR-5: Hook and autonomy rules
- **Description**: Decision kind `push-mr` becomes delegated at level `autonomous` only for the two commands of FR-1 and
  FR-2 run from the main session. `aidlc-git pr merge --confirm` is added to rule `human-only` (denied for the agent below
  `autonomous`). Raw `git push`, `gh pr create`, `gh pr merge`, `glab mr create`, `glab mr merge` stay denied for the
  agent at every level; `aidlc-git` is the only path.
- **Acceptance Criteria**:
  - `aidlc-run decide-allowed` and the hook give the same answer for every combination of level x caller x command.
  - raising the autonomy level stays a human decision (unchanged).
  - the denial message at levels below `autonomous` keeps the current text plus the hint that level `autonomous` allows it.
- **Priority**: Must

### FR-6: Stop and report on failure
- **Description**: A failure of `publish` or `pr merge` (push refused, MR/PR creation failed, red or pending CI after
  the wait, conflict, head mismatch, remote refusal) stops the flow. The agent does not repair, retry with other flags,
  force-push or rebase; the MR/PR stays open.
- **Acceptance Criteria**: output names the failed step, the reason, the MR/PR URL when it exists and the remaining
  commands; the construction agent passes this report to the developer and ends the intent flow.
- **Priority**: Must

### FR-7: Construction completion at level autonomous
- **Description**: At the end of an intent whose level is `autonomous`, the construction agent runs, after
  `aidlc-git intent finish`, `aidlc-git publish --intent <id> --confirm` and then `aidlc-git pr merge --intent <id>
  --confirm`. At lower levels it keeps printing the commands for the developer.
- **Acceptance Criteria**: the construction agent definition and the execution guide describe both branches; at
  `assisted` no publish or merge is run by the agent.
- **Priority**: Should

### FR-8: Rules and documentation
- **Description**: CLAUDE.md section 3 states that push, MR/PR creation and merge into the target branch are done by the
  developer, or by the main session at level `autonomous` through `aidlc-git publish` / `aidlc-git pr merge`; release and
  hotfix stay human-only. The comment of `memory-bank/autonomy.yaml`, `docs/{en,ru}/git/workflow.md` (sections on
  publish, new `pr merge`), `docs/{en,ru}/git/hooks.md` (rule `human-only`) and the execution docs on autonomy levels
  are updated in both languages with identical content.
- **Acceptance Criteria**: no document states that push/MR/PR are human-only at every level; en and ru trees match.
- **Priority**: Must

### FR-9: Edit-only path rules in the worker permission profile
- **Description**: The permission profile written by `aidlc-run start` (`run/permissions.json`) expresses every path
  allow and deny rule as `Edit(<path>)` only. Claude Code applies an `Edit(...)` rule to every file-editing tool and
  reports each `Write(...)` path rule as "never matches" at worker start.
- **Acceptance Criteria**:
  - the generated `permissions.allow` and `permissions.deny` contain no `Write(...)` entry; every path that had a
    `Write(...)` entry keeps its `Edit(...)` entry.
  - the worker starts without "Deny rule Write(...) never matches" warnings.
  - the hook decisions of `src/hook/worker-profile.ts` for Write, Edit, MultiEdit and NotebookEdit on guarded paths stay
    unchanged.
- **Priority**: Should

### FR-10: Verifier roles selected by the developer
- **Description**: The verifier roles of every `tdd-verified-construction-bolt` are chosen by the developer, at every
  autonomy level including `autonomous`; the coordinator and workers never choose them. The inception agent asks the
  question during bolt planning, one multi-select per `tdd-verified-construction-bolt`, offering the registered roles of
  `memory-bank/verification.yaml` (built-in and custom verifiers). The roles of `required_roles` are marked mandatory,
  and `default_roles` is offered as the suggested selection. The selection of each bolt is shown at Checkpoint 3 and
  written to `bolt.md` as `verification.roles` and `verification.roles_selected_by: <developer name>`. A
  `tdd-verified-construction-bolt` created during construction (for example a hardening bolt split off at CP-C) gets
  the same question before `aidlc-run start`. `aidlc-gate init` refuses a `tdd-verified-construction-bolt` whose
  `bolt.md` lacks `verification.roles` or `verification.roles_selected_by`, and one whose `roles_selected_by` is empty or
  a reserved non-human value. No fallback to `default_roles` remains.
- **Acceptance Criteria**:
  - `aidlc-gate init` on a bolt without `verification.roles` exits with the config error code. The message names the
    missing key and the action: the developer selects the roles at bolt planning. No `verification/state.json` is
    written.
  - `aidlc-gate init` on a bolt with `verification.roles` but without `verification.roles_selected_by`, or with
    `coordinator`, `agent`, `worker`, `auto`, `default` or an empty value (case-insensitive), is refused the same way.
  - with both keys valid, `init` proceeds as before. The existing checks on the selection stay unchanged: non-empty,
    registered roles, required roles present. `verification/state.json` records `roles_selected_by` next to the
    selected roles.
  - bolts whose `verification/state.json` already exists are not affected; `aidlc-run start` accepts the new key.
  - the bolt-plan and review (Checkpoint 3) skills of the inception agent and the construction agent require the
    question at every level and forbid choosing the roles for the developer. They reach `.specsmd/` through
    `third_party/specsmd/patches`.
  - documentation in `docs/en` and `docs/ru` describes the selection, the bolt keys and the refusal, with identical
    content.
- **Priority**: Must

---

## Non-Functional Requirements

### Security
| Requirement | Standard | Notes |
|-------------|----------|-------|
| Merge pinned to verified commit | `--match-head-commit <sha>` | a commit pushed after the checks is never merged |
| No protection bypass | no `--admin`, `--force`, `--no-verify`, `--auto` | remote branch protection and required reviews apply |
| Gate anchored in a human decision | raise to `autonomous` stays human-only | an agent cannot enable its own publish rights |
| Static reading of the command | unreadable `--intent` / target -> deny | same parser rules as the current hook |

### Reliability
| Requirement | Metric | Target |
|-------------|--------|--------|
| CI wait bounded | `ci_wait_ms` | default 30 min, polling interval >= 10 s |
| Re-run after a partial failure | `publish` with an existing pushed branch and open MR/PR | completes remaining steps, no duplicate MR/PR |

### Compatibility
| Requirement | Metric | Target |
|-------------|--------|--------|
| Behavior below `autonomous` unchanged | existing hook and autonomy tests | pass unchanged |
| `git.yaml` without new keys | loader defaults | `require_ci: true`, `ci_wait_ms: 1800000` |

---

## Constraints

- Tooling: `pr_tool` `gh` (GitHub, `origin` = github.com/MorozFir/Clodus); `glab` shape kept symmetric.
- No CI workflow in the repository; the project relies on `require_ci: false` and the local suite.

## Assumptions

| Assumption | Risk if Invalid | Mitigation |
|------------|-----------------|------------|
| `gh` is authenticated in the main session environment | publish/merge fail | stop and report (FR-6) |
| Remote branch protection of `dev` allows a merge without a required review | `gh pr merge` refused | stop and report; the developer merges |

## Open Questions

| Question | Owner | Due Date | Resolution |
|----------|-------|----------|------------|
| None | - | - | - |
