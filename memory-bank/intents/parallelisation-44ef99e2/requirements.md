---
intent: parallelisation-44ef99e2
phase: inception
status: inception-complete
autonomy: autonomous
created: 2026-10-19T17:50:45Z
updated: 2026-10-19T19:00:00Z
git:
  topic_branch: feature/parallelisation
  base_branch: dev
  topic_worktree: /home/morozfir/orca/workspaces/Clodus/feature-parallelisation
  inception_branch: null
  operations_branch: null
---

# Requirements: parallelisation-44ef99e2

## Intent Overview

**Type**: Enhancement + Refactor (brown-field; delegation of `model-selection`, git workflow of `git-workflow-87d7fac1`,
verification loop of `verification-agents`).

Introduce a parallel execution methodology for AI-DLC: independent bolts run concurrently, either in Orca workers or,
without Orca, in background Claude Code subagents; every question to the human arrives in the single terminal where the
work was started (the coordinator session on the human's branch); the human chooses one of three autonomy levels.
Simplify the git model: no stage branches, short bolt branches only where isolation is needed, no record commits, bolt
branches integrate into the human's branch and that branch goes to a configurable target.

### Observed (analysis of 2026-10-19)

Delegation:

- Two incompatible models. The tooling delegates one *stage* into `--worktree current` and keeps checkpoints in the
  coordinator (`integrations/specsmd/src/models/delegate/orca.ts:35-48`, `.specsmd/aidlc/skills/construction/bolt-start.md:174-233`).
  The practice delegates a *whole bolt* to an Orca worker in the bolt worktree, and the worker runs the checkpoints
  through `orca ask`. The practice exists only in personal memory and in `researcher-agent/requirements.md:266-271`;
  all 25 recorded runs are `executor: subagent`, no `models/briefs` exist.
- The construction agent is sequential ("which bolt" -> execute -> "next bolt"); parallel stages and worker
  supervision are out of scope of `model-delegation` (`construction-stage-delegation.md:49`, `unit-brief.md:29`).
- No parallel bolt path without Orca.
- Questions reach the human only if the coordinator polls: asks unanswered for ~22 h, `coordinator_handle` pointing at
  a stale terminal, asks visible only with `check --all`, `reply` not waking an idle worker, worker permission prompts
  invisible to the coordinator.
- The human-only guard applies only to hook input with `agentId` (`hook/bash-rules.ts:870-875`); Orca workers record
  `--approved-by` decisions themselves.
- Approval policy ("approve CPs by recommendation, ask only push/MR, spec-wrong, abort") is duplicated in five
  per-intent memory files; resource limits (RAM, vitest flock, at most 2 verifiers) exist only in memory.
- `probeOrca` and the worker argv call bare `orca`, which resolves to the screen reader outside Orca terminals.

Git:

- Three branch levels: `dev` -> topic -> {inception, one per bolt, operations}; operations was never used.
- Intent `gate-round-budget-0d16ae8f` (2 bolts): 7 merge commits (3 integrate, 3 "merge dev into topic", 1 PR) and
  3 record commits; 4 branches, 4 worktrees. Branch names reach ~115 characters (`name_max_length: 120`).
- Each `integrate` makes a separate record commit to store `integrated_commit` (`git/commands/integrate.ts:413-649`).
- Merging `dev` or the topic into a bolt branch breaks the gate test lock; this produced intents `gate-upstream-relock`
  and `gate-stability-scope`.
- `topic start` refuses a topic branch created by the human (`git/commands/start.ts:106-110`): this intent could not
  be started by the tool.
- `intent finish` parses branch names back into intents (`git/finish/checks.ts:290`), against rule R1 of
  `git-workflow-87d7fac1`.

### Expected

One documented coordinator loop runs a bolt DAG with N workers through Orca or native subagents; the human talks only
to the coordinator terminal and chooses how much it decides alone; an intent needs one human branch plus one short
branch per isolated bolt, and every integration is one merge commit.

---

## Business Goals

| Goal | Success Metric | Priority |
|------|----------------|----------|
| Parallel bolts with and without Orca | Independent bolts of one intent run concurrently on both backends; wall time of a wave < sum of its bolt times | Must |
| One human interface | 100% of questions to the human appear in the coordinator terminal; 0 local prompts in workers | Must |
| Selectable autonomy | 3 levels chosen per intent (project default as recommendation), switchable, applied by the coordinator and audited | Must |
| Simpler git | No stage branches, no record commits, at most 1 merge commit per isolated bolt; measured against the baseline | Must |
| Fact-based metrics | Baseline from history before the change, the same metrics after, targets fixed from the baseline | Must |

---

## Functional Requirements

### FR-1: Measurement baseline and metrics
- **Description**: A command computes process metrics for an intent or a range of history: branches per intent,
  merge and record commits per bolt, maximum branch name length, worktrees created, "merge dev" commits, bolts run in
  parallel, wave wall time vs sum of bolt times, question count by kind, question latency (asked -> shown in the
  coordinator terminal -> answered), worker idle time waiting for an answer, human interactions per autonomy level.
  Sources: git history, `memory-bank` frontmatter and logs, run records (`aidlc-models record`), coordinator event log
  (FR-6).
- **Acceptance Criteria**: the baseline report for the last completed intents (`gate-round-budget-0d16ae8f`,
  `gate-stability-scope-e4146226`, `git-workflow-followups-ba4ddd98`, `model-selection`, `researcher-agent`) is
  stored in this intent; metrics that history cannot provide are marked `unavailable` with the reason; targets for
  NFR "Process" are set from the baseline at the checkpoint of the measuring bolt; the final report of this intent
  compares baseline and result.
- **Priority**: Must

### FR-2: Execution backends for a bolt
- **Description**: One bolt runner contract with two backends: `orca` (Orca worker in the bolt worktree) and
  `subagent` (Claude Code background subagent in its own worktree; Claude Code only). Selection order: per-intent
  setting, project setting, then `orca` when the Orca probe succeeds, else `subagent`; `session` runs the bolt in the
  coordinator itself (sequential). The existing stage-level `delegate` is reconciled with this contract: one
  documented model, no unused path.
- **Acceptance Criteria**: the same bolt plan runs to completion on `orca` and on `subagent`; the choice and its reason
  are recorded in the run record; with Orca unreachable the runner falls back to `subagent` unless `orca` is forced
  (then it refuses with exit 3); the Orca binary is resolved per the orchestration skill rule (`ORCA_CLI_COMMAND` /
  `orca-ide`), never bare `orca` outside an Orca terminal.
- **Priority**: Must

### FR-3: Decision rules: orchestration vs subagents
- **Description**: The methodology documents when each backend is preferred, and the runner applies the rules by
  default: subagents for bounded, non-interactive work whose result returns to the coordinator (verification roles,
  refuters, research, review, short bolts); Orca for long bolts, bolts that need their own visible terminal, work that
  must survive compaction of the coordinator context, and clients other than Claude Code. Constraints that force the
  choice (for example a backend that cannot spawn nested subagents) are stated with evidence.
- **Acceptance Criteria**: a decision table in the docs (en, ru) with each rule and its reason; the runner reports
  which rule selected the backend; verification roles of a tdd-verified bolt run under both backends.
- **Priority**: Must

### FR-4: Coordinator loop over a bolt DAG
- **Description**: The construction agent runs a coordinator loop: builds the DAG from `requires_bolts` /
  `enables_bolts`, starts every ready bolt up to `max_parallel_bolts`, waits for events (done, question, escalation,
  failure) without busy polling, integrates finished bolts into the human branch in dependency order, starts the next
  ready bolts, cleans up workers, worktrees and branches. File ownership (`owned_paths`) of bolts running concurrently
  must not overlap; overlap blocks the second bolt until the first is integrated.
- **Acceptance Criteria**: a DAG with two independent bolts and one dependent bolt runs as two concurrent bolts then
  one; overlapping `owned_paths` are refused before start; after the loop no worker, worktree or bolt branch of the
  intent remains; the loop can be resumed after a coordinator restart from recorded state.
- **Priority**: Must

### FR-5: Resource limits
- **Description**: Project settings for `max_parallel_bolts`, verifiers per bolt, refuters, and a memory threshold;
  test runs of concurrent bolts are serialized or limited per settings (today: flock, `--maxWorkers=2`, memory notes).
- **Acceptance Criteria**: limits are read from one settings file; default `max_parallel_bolts` is 5; the loop does not
  start a bolt when the limit or the memory threshold is reached and reports why; defaults are documented.
- **Priority**: Should

### FR-6: Single human interface (question routing)
- **Description**: Only the coordinator in the terminal where the intent was started talks to the human. Workers and
  subagents never open a local prompt. A question is a structured event (kind, bolt, stage, options, recommendation)
  sent to the coordinator: Orca workers through `ask`; subagents by ending with a `needs-decision` result and being
  resumed with the answer (context kept). The coordinator waits blocking on events, shows each question in its
  terminal, sends a notification when a human answer is pending, and delivers the answer so the worker resumes
  (waking an idle Orca worker). Every question and answer is appended to a coordinator event log.
- **Acceptance Criteria**: under both backends a question from a running bolt appears in the coordinator terminal
  within 60 s while the coordinator is active; after a coordinator restart pending questions are shown again (none
  lost); the worker resumes after the answer without manual `terminal send`; the event log lists ask, show and answer
  times.
- **Priority**: Must

### FR-7: Non-interactive workers (permissions)
- **Description**: Workers are launched with a permission profile that covers the bolt (paths, commands of the
  stage), so no permission prompt blocks them. An action outside the profile becomes an escalation event to the
  coordinator, not a hidden prompt.
- **Acceptance Criteria**: a bolt of each type completes on both backends without a permission prompt in the worker;
  an out-of-profile action produces an escalation visible in the coordinator terminal.
- **Priority**: Must

### FR-8: Three autonomy levels
- **Description**: The autonomy level is a property of each intent: the developer chooses it when the intent is
  created (the project file `memory-bank/autonomy.yaml` only supplies the recommended default) and can switch it during
  the intent; different intents of one project run at different levels:
  - `supervised`: every checkpoint, disposition and procedural approval goes to the human.
  - `assisted`: the coordinator approves procedural decisions (lint, test structure, consequent conflicts) by
    recommendation and reports them; checkpoints and findings go to the human.
  - `autonomous`: the coordinator approves checkpoints and dispositions by recommendation; only push/MR, spec-wrong,
    abort and scope changes go to the human.
  Decisions taken by the coordinator are recorded with the level and the rule that allowed them.
- **Acceptance Criteria**: intent creation asks the developer for the level (recommended: project default) and
  records it as `autonomy:` in the intent's `requirements.md`; two intents of one project resolve to their own levels;
  the project file holds only the default; the five per-intent automation memory files are replaced by this setting; each decision record states `decided-by: human|coordinator` and the
  level; a decision outside the level is refused.
- **Priority**: Must

### FR-9: Human-only decisions enforced for workers
- **Description**: Human and coordinator decisions (`aidlc-gate` human-only commands, `--approved-by`) can be recorded
  only by the coordinator session; Orca workers and subagents are refused regardless of `agentId`.
- **Acceptance Criteria**: a human-only command run in an Orca worker and in a subagent is denied; the same command in
  the coordinator succeeds; tests cover both backends.
- **Priority**: Must

### FR-10: Host branch and configurable target
- **Description**: An intent starts on the human's branch, the branch checked out in the coordinator terminal (created
  by the human or by the tool when the human is on a protected branch). All bolt branches integrate into the host
  branch. The host branch goes to a target branch that is configurable per project (default `dev`) and per intent
  (any non-host branch, e.g. `main` for hotfix or another feature branch).
- **Acceptance Criteria**: starting an intent on an existing branch records it without creating a new branch;
  starting on a protected branch creates `<type>/<name>` from it; the target is stored in the intent and used by
  `intent finish` / MR preparation; a target equal to the host branch is refused.
- **Priority**: Must

### FR-11: No stage branches
- **Description**: Inception and operations artifacts are committed directly on the host branch; `stage start` and
  stage integration are removed.
- **Acceptance Criteria**: an intent from inception to finish creates no inception or operations branch; skills and
  docs no longer mention stage branches.
- **Priority**: Must

### FR-12: Bolt branches only where needed, short names
- **Description**: A bolt runs on its own branch and worktree when it runs concurrently with another bolt or in a
  worker; a bolt run in the coordinator session alone may run directly on the host branch (configurable:
  `bolt_branches: when-isolated | always`). Bolt branch name `bolt/<bolt-id>`; the `--` separator and stage segment
  disappear from new branches.
- **Acceptance Criteria**: sequential session bolts with `when-isolated` create no branch; concurrent bolts each get
  `bolt/<bolt-id>`; the gate (`base_commit`, test lock, changed lines) works for both cases; the branch name guard and
  classifier accept the new form.
- **Priority**: Must

### FR-13: One merge commit per integration, no record commits
- **Description**: A bolt branch integrates into the host branch with one `--no-ff` merge commit carrying the bolt id
  in a trailer. Integration state (`integrated`, dependency check of `bolt start`, `intent finish`, `status`) is
  derived from git (ancestry + trailer), not from a frontmatter field written by a second commit. Branch names are
  never parsed into ids.
- **Acceptance Criteria**: integrating a bolt adds exactly one commit to the host branch; `status`, dependency check
  and `intent finish` give the same results as today on the fixtures; no code path parses branch names into ids.
- **Priority**: Must

### FR-14: Upstream sync policy
- **Description**: The target branch is merged into the host branch only when no bolt of the intent is in a verify
  loop; bolt branches never receive host or target merges. Conflicts at integration are resolved on the host branch
  after the bolt is complete, not in the bolt branch.
- **Acceptance Criteria**: the tool refuses `sync` while a bolt is active and explains why; integrate with conflicts
  leaves the host branch clean and gives the resolution procedure; docs state the policy.
- **Priority**: Must

### FR-15: Conversion of existing git blocks and removal of the legacy path
- **Description**: Existing `git:` blocks of intents and bolts of this repository (stage fields, `integrated_commit`,
  legacy intents without a block) are converted once to the new schema by a one-off coordinator script that is not
  part of the toolkit; integration of historical bolts is derived from their existing "integrate bolt" merges. The
  legacy code path is removed. (Scope change 2026-10-20: no `aidlc-git migrate` command, the repository has a single
  user.)
- **Acceptance Criteria**: after the one-off conversion `status` reports all historical bolts consistently; no
  "legacy" branch remains in skills or code; the conversion script is kept only in the bolt directory of
  `git-model-migration-44ef99e2` as a record.
- **Priority**: Must

### FR-16: Rules, skills and documentation
- **Description**: CLAUDE.md sections 3-4, `memory-bank/git.yaml`, `aidlc-git`, the hook guard, construction,
  inception and operations skills, bolt types and docs (en, ru) are updated to the new model; personal memory files
  that describe the old practice are reduced to pointers.
- **Acceptance Criteria**: docs in `docs/en` and `docs/ru` cover parallel execution, backends, decision rules,
  autonomy levels, question routing, git model and migration with identical content; CLAUDE.md matches the tool
  behavior.
- **Priority**: Must

### FR-17: Effort ranked by task complexity, bolt worker on a light default
- **Description**: The reasoning effort of every delegated stage and role is chosen by the complexity of the task,
  like the model tier: ordinary mechanical work defaults to `medium`; `high` is reserved for high-complexity bolts and
  for stages that need it by nature (security review, refuting, spike exploration, requirements). The whole-bolt worker
  (stage `construction.worker`), which only drives the methodology steps and records state, defaults to the standard
  tier (`sonnet`) with effort `medium` regardless of bolt complexity; the roles it spawns keep their own resolution.
  Every default is configurable: per complexity level and per stage in the project rules
  (`memory-bank/model-selection.yaml`), and per bolt by pin.
- **Acceptance Criteria**: `aidlc-models resolve` returns effort `medium` for low and medium complexity of ordinary
  stages and `high` only for high complexity or for stages declared high; `construction.worker` resolves to the
  standard tier and effort `medium` for every complexity; a project rule `effort_by_complexity` and a stage effort
  override change the result; the resolution reports where the effort came from (provenance).
- **Priority**: Must

---

## Non-Functional Requirements

### Process (targets set from the FR-1 baseline)
| Requirement | Metric | Target |
|-------------|--------|--------|
| Branches per intent | branches created | 1 host + concurrent bolts only |
| Merge overhead | merge commits per isolated bolt | 1 |
| Record commits | commits per integration besides the merge | 0 |
| Branch name length | max characters | < 60 (baseline median 95) |
| Parallel speedup | wave wall time / sum of bolt times | < 1 for waves of >= 2 bolts |
| Question latency | asked -> shown in coordinator terminal | < 60 s while coordinator active |

### Reliability
| Requirement | Metric | Target |
|-------------|--------|--------|
| Lost questions | questions not shown after restart | 0 |
| Leftovers | workers, worktrees, bolt branches after intent finish | 0 |
| Resume | coordinator restart mid-DAG | continues from recorded state |

### Security
| Requirement | Standard | Notes |
|-------------|----------|-------|
| Human-only decisions | hook guard | enforced for Orca workers and subagents (FR-9) |
| Push and MR | human-only | unchanged at every autonomy level |

### Compatibility
| Requirement | Metric | Target |
|-------------|--------|--------|
| Clients | parallel without Orca | Claude Code only |
| Orca path | clients | existing client support kept, no new Codex work |
| Gate | existing gate tests | pass unchanged or updated with the git model |

---

## Constraints

### Technical Constraints

**Project-wide standards**: loaded from `memory-bank/standards/` by the construction agent.

**Intent-specific constraints**:

- A verified bolt needs a stable fork point (`base_commit`) and must not receive upstream merges during its verify loop
  (`gate/loop/commands-lifecycle.ts:80-133`, `gate/tests/lock.ts:526-625`).
- Integration stays a merge commit: squash or rebase break ancestry checks.
- Concurrent bolts need separate worktrees.
- Claude Code subagents run inside the coordinator process: they end when the coordinator session ends; nested
  subagent spawning availability must be verified (it decides how verification roles run inside a subagent bolt).
- Orca is optional: every Must requirement works without Orca.
- This intent itself runs on the new model: inception on the host branch `feature/parallelisation` without an
  inception branch (approved deviation from CLAUDE.md section 3 until FR-16 lands).

### Business Constraints

- Only Claude Code for the non-Orca backend.
- Push and MR/PR stay human actions.

---

## Assumptions

| Assumption | Risk if Invalid | Mitigation |
|------------|-----------------|------------|
| Background subagents can be resumed with their context after returning a question | Subagent backend cannot ask mid-bolt | Split the bolt at checkpoints into separate subagent runs with a handoff file |
| A Claude Code subagent cannot spawn nested subagents | Verification roles cannot run inside a subagent bolt | Coordinator runs the verification roles for subagent bolts |
| Orca `check --wait` and a Monitor-style wait give event-driven waiting | Coordinator busy-polls | Background watcher with notifications |
| Historical "integrate bolt" merges identify every integrated bolt | Migration cannot derive integration | Keep historical `integrated_commit` values as migration input |
| Permission profiles can be passed to workers on both backends | Workers block on prompts | Escalation event plus documented allowlist |

---

## Open Questions

| Question | Owner | Due Date | Resolution |
|----------|-------|----------|------------|
| Final targets of NFR "Process" | developer | checkpoint of the baseline bolt | Resolved at CP-C of process-metrics-baseline-44ef99e2: `metrics/targets.yaml` (baseline min/median/max: branches 4/8/18, merges per bolt 1.5/2/3.5, record commits 0/1/1, branch name 82/95/114, speedup 0.34/0.54/0.79) |
| `bolt_branches` default: `when-isolated` or `always` | developer | Checkpoint 2 | Resolved: `when-isolated` |
| Name of the host-branch concept in docs ("host branch" vs "topic branch") | developer | Checkpoint 2 | Resolved: "topic branch", redefined as the branch of the coordinator terminal |
| Default number of concurrent workers | developer | Checkpoint 2 | Resolved: `max_parallel_bolts: 5` |
| Autonomy scope | developer | Checkpoint 3 | Resolved: chosen per intent at creation; project file is the recommended default |
| Fourteen open points of the story drafts | developer | Checkpoint 3 | Resolved: recommendations accepted, recorded in inception-log.md |
