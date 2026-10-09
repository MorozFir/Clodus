---
intent: git-workflow-87d7fac1
phase: inception
status: draft
created: 2026-10-09T11:13:47Z
updated: 2026-10-09T11:30:20Z
git:
  topic_branch: feature/git-workflow
  base_branch: dev
  inception_branch: feature/git-workflow--inception--git-workflow-87d7fac1
  operations_branch: null
---

# Requirements: git-workflow-87d7fac1

## Intent Overview

Every git operation of the AI-DLC lifecycle runs through one deterministic CLI (`aidlc-git`) called from fixed
points of the skills, stays within the rules of `CLAUDE.md` (sections 1-4), and is enforced by a hook, not only by
prose.

**Type**: Enhancement (brown-field; extends the vendored AI-DLC flow and `integrations/specsmd/`).

Functional and non-functional requirements are generated after Checkpoint 1. The source request below is the
authoritative input.

## Source Request

### Problem

The AI-DLC flow vendored in `.specsmd/aidlc/` has no git steps. Agents and skills do not create branches or
worktrees, do not commit stage artifacts, do not integrate bolts and do not prepare MR/PRs. The Gitflow rules of
`CLAUDE.md` (section 3) and the identifier rules (section 4) are followed only by discipline. Observed consequences:

- Work branches, stage commits and `merge(<intent>): integrate bolt <bolt-id>` commits are made by hand and vary in
  form.
- Nothing prevents commits, merges or pushes to `main` and `dev`.
- Branch and worktree names are not recorded in memory-bank artifacts.
- Ordinal identifiers survive in upstream skills and scripts (examples `001-{unit-name}` in
  `skills/construction/bolt-list.md` and `navigator.md`, `001-{title-slug}.md` in `skills/inception/story-create.md`,
  `001-{title}.md` in `.specsmd/aidlc/README.md`, legacy `016` id handling in `scripts/bolt-complete.cjs`, legacy
  `001-name` match in `scripts/artifact-validator.cjs`).

### Decisions already made

- **Separate inception branch.** Inception runs in its own work branch and worktree and is merged into the topic
  branch after review. The topic branch receives only reviewed results.
- **Worktree provider: Orca first, git as fallback.** The CLI creates worktrees through
  `orca worktree create --name <...> --base-branch <topic> --parent-worktree branch:<topic>` so they are visible and
  linked in Orca IDE. When the Orca runtime is unreachable (`orca status`) or disabled in config, it falls back to
  `git worktree add`. In both cases the CLI verifies the result (branch, path, base commit) and records it.
- **Bolt integration into the topic branch:** local `--no-ff` merge by default, MR/PR as a configuration option.
  Topic → `dev`, `release/*` → `main` + `dev` and `hotfix/*` → `main` + `dev` always go through MR/PR.
- **Push and MR/PR creation are never automatic.** The CLI prepares the title and body; pushing and opening the
  MR/PR require explicit confirmation from the developer.

### R1. Identifiers: symbolic, collision-free, independent of branch names

- Intent, unit, bolt and story ids are kebab-case slugs as in `CLAUDE.md` section 4 and `memory-bank.yaml`: intent
  `<intent-slug>`, unit `<unit-slug>`, bolt `<unit-slug>-<bolt-slug>`, story `<story-slug>.md`. No ordinal prefixes,
  counters or values derived from the number of existing items.
- Ids are the source of truth. Branch names are derived from ids, never the other way round: no code or skill parses
  an id out of a branch name. The mapping id → branch → worktree is stored in artifact frontmatter (R4) and read from
  there. Renaming or recreating a branch does not change any id.
- Ordering of bolts is expressed only through `requires_bolts` / `enables_bolts`, never through id order.
- Uniqueness check is one deterministic command
  (`aidlc-git id check --kind intent|unit|bolt|story --id <id> [--unit <unit>]`) used by intent-create, units,
  bolt-plan, bolt-replan and story-create instead of the current prose instructions. It checks: `memory-bank/` of the
  current tree, `dev` (`git ls-tree`), every local and remote branch (after `git fetch --prune`, skipped with a
  warning when offline), and branch names of every worktree. Exit code distinguishes free, taken (with the location)
  and check incomplete.
- Remove the ordinal leftovers listed in Problem: replace examples with symbolic ids; drop legacy numeric id support
  in `bolt-complete.cjs` and `artifact-validator.cjs` (or reject numeric ids with a clear error). Changes to vendored
  files go through the `aidlc-sync` patch set.

### R2. Branch naming

- Topic branch: `<type>/<name>`, `<type>` ∈ `feature | fix | hotfix | release`, `<name>` kebab-case. Created from
  `dev` (`main` for hotfix). `<name>` is chosen by the developer and is not required to equal the intent id; one topic
  branch holds one intent.
- Work branches: `<type>/<name>--<stage>[--<bolt-id>][--<intent-id>]`, separator `--`:
  - inception: `<topic>--inception--<intent-id>`
  - construction: `<topic>--construction--<bolt-id>--<intent-id>`
  - operations: `<topic>--operations--<intent-id>`
- The CLI builds names from ids with one function and validates any name against one pattern; the same pattern is
  used by the hook (R6). Define the behavior when a generated name exceeds a length limit (reject with a message; no
  silent truncation that could produce collisions).
- Worktree directory name: the branch name with `/` replaced by `-`, matching the existing Orca layout
  (`workspaces/Clodus/feature-git-workflow`).

### R3. CLI `aidlc-git`

New binary in `integrations/specsmd/src/bin/aidlc-git.ts`, built on `src/shared/git.ts`, with the same conventions as
`aidlc-gate` and `aidlc-sync` (exit codes, logging, JSON output, argv-only subprocesses, no shell strings). Commands:

- `id check` — R1.
- `topic start --type <type> --name <name> --intent <intent-id>` — creates the topic branch from an up-to-date base,
  then the inception work branch and worktree.
- `stage start --intent <id> --stage inception|operations` and `bolt start <bolt-id>` — create the work branch and
  worktree from the topic branch. `bolt start` refuses when a bolt from `requires_bolts` is not yet contained in the
  topic branch (`git merge-base --is-ancestor`), naming the missing bolts.
- `commit --intent <id> --stage <stage> [--bolt <id>] --summary <text>` — commits the artifacts of the current stage
  with a Conventional Commits message built from a template (R5). Refuses on protected branches and on branches that
  do not belong to the given intent/bolt.
- `integrate --intent <id> (--stage inception|operations | --bolt <id>)` — `--no-ff` merge of the work branch into the
  topic branch with a generated body (changed paths grouped by module), then removes the worktree and the merged
  branch. On conflicts: stop, leave the repository in a clean, documented state, report the conflicting files. Never
  resolve conflicts automatically.
- `intent finish <intent-id>` — gate before the MR/PR to `dev` (R7) and generation of the MR/PR title and body.
- `release start|finish`, `hotfix start|finish` — Gitflow for `release/*` and `hotfix/*`.
- `status` — the topic branch, work branches and worktrees of an intent with their merge state.

### R4. Recorded state

- `requirements.md` of the intent: frontmatter block `git:` with `topic_branch`, `base_branch`, `inception_branch`,
  `operations_branch`.
- `bolt.md`: `git:` block with `branch`, `worktree`, `base_commit`, `integrated_commit`.
- For `tdd-verified-construction-bolt`, `bolt start` and `aidlc-gate init` must agree on `base_commit`; define which
  one records it and how the other checks it.
- Construction and inception logs get entries for branch creation and integration.

### R5. Messages

- Templates for stage commits, completion commits, integration merges and MR/PR bodies, following `CLAUDE.md`
  section 2 (English, Conventional Commits, dry technical text, list of concrete changes).
- Existing practice to keep: `docs(<scope>): record stage <stage> of bolt <bolt-id>`,
  `docs(<scope>): complete bolt <bolt-id>`, `merge(<intent>): integrate bolt <bolt-id>` with a per-path change list.
- No attribution trailers and no mention of agents outside the allowed paths of `CLAUDE.md` section 1.

### R6. Enforcement

- Extend `aidlc-hook pre-tool-use` (Bash guard) to block: commit, merge, rebase, reset and push on `main` and `dev`;
  force push to topic branches; creating branches whose names do not match R2; commit messages that are not
  Conventional Commits or contain attribution trailers.
- Add a repository `commit-msg` hook (and protected-branch check in `pre-commit` / `pre-push`) so the same rules apply
  to developers, not only to agents. Installation must be explicit and documented.
- The hook must not block the git calls made by `aidlc-git` and `aidlc-gate` themselves.

### R7. Intent completion gate

`intent finish` refuses unless: all bolts and units of the intent are complete and integrated into the topic branch;
no work branch of the intent is left unmerged; documentation exists in both `docs/en/` and `docs/ru/` with mirrored
file names (and README files if affected); the diff to `dev` contains no agent mentions outside the allowed paths.

### R8. Skill wiring

Call the CLI from fixed points and replace the prose git instructions:

- `inception/intent-create`: id check, topic start.
- `inception/requirements`, `units`, `story-create`, `bolt-plan`: id check; commit at each checkpoint.
- `inception/review`: integrate `--stage inception`.
- `construction/bolt-start`: step 6 → bolt start; step 9 → commit; step 10 and `scripts/bolt-complete.cjs` →
  completion commit and integrate `--bolt`.
- `construction/bolt-replan`: id check; a split or renamed bolt that already has a branch is handled explicitly.
- `operations/build`: version tag from the CLI; operations stage branch via stage start.
- `master/route-request` and `analyze-context`: read the `git:` blocks to report where work lives.

### R9. Configuration

`memory-bank/git.yaml`: `base_branch`, `protected_branches`, `remote`, `worktree_provider: orca|git`, worktree root,
`bolt_integration: local-merge|pr`, `merge_strategy: no-ff`, `pr_tool`, name length limit. Validated against a
schema like `memory-bank/verification.yaml`.

### R10. Collision-free id creation across branches (added at Checkpoint 1, 2026-10-09)

Rationale: the check of R1 sees only ids that already exist in `memory-bank/`, `dev`, branches and worktrees at the
moment of the check; two branches that have not pushed yet can pick the same slug. Ids must therefore be unique by
construction, without coordination between branches.

- Intent id: `<intent-slug>-<hash>`, where `<hash>` is 8 lowercase hex characters from a cryptographically random
  nonce (4 bytes), generated once at intent creation and stored in the artifacts. Re-creating an intent with the same
  slug produces a different id. Example: `git-workflow-87d7fac1`.
- Bolt id: `<unit-slug>-<bolt-slug>-<intent-hash>`; the hash is the hash of the owning intent, a bolt has no nonce of
  its own. Bolts of different intents cannot collide; within one intent the `<unit-slug>-<bolt-slug>` part must be
  unique (checked by `id check` against the intent's branches and worktrees).
- Unit id: `<unit-slug>`, unique within the intent (directory `memory-bank/intents/<intent-id>/units/`).
- Story id: `<story-slug>.md`, unique within the unit.
- `id check` (R1) stays as a guard against random hash collisions and slug collisions inside one intent.
- The hash is never parsed out of a branch name (R1); the CLI reads it from the intent artifacts.
- Existing ids of `verification-agents` are not renamed (legacy format without hash).
- `CLAUDE.md` section 4, `.specsmd/aidlc/memory-bank.yaml` (naming) and the upstream skills that describe id formats
  are updated to this format (vendored files through the `aidlc-sync` patch set).

### Constraints

- Follow `CLAUDE.md` in full: symbolic ids, bilingual comments (EN then RU), bilingual docs, Gitflow, no agent
  mentions in visible artifacts.
- Code units use `default_bolt_type: tdd-verified-construction-bolt`; documentation-only units use
  `simple-construction-bolt`.
- Git behavior is tested against temporary repositories (no network, no real remote); Orca calls behind an interface
  with a fake in tests.
- No destructive operation (branch deletion, worktree removal, reset) without verifying the branch is merged.

### Expected units (proposal, refine during inception)

- `git-cli` — `aidlc-git` commands, naming, id check, recorded state, message templates.
- `git-guards` — hook rules and repository git hooks.
- `git-skill-wiring` — skill and script patches through `aidlc-sync`, removal of ordinal leftovers.
- `git-workflow-docs` — `docs/en/` and `docs/ru/` guides and README updates.

### Out of scope

- Automatic conflict resolution.
- Automatic push or MR/PR creation without confirmation.
- CI pipeline changes beyond running the new tests.

## Observations During Intent Creation

- `orca worktree create --name feature/git-workflow--inception--git-workflow` (Orca runtime reachable) created the
  branch `MorozFir/feature-git-workflow-inception-git-workflow` and the directory
  `feature-git-workflow-inception-git-workflow`: Orca prefixes the branch with the account name, replaces `/` and
  `--` with `-`, and ignores the requested branch name. The branch was renamed by hand to
  `feature/git-workflow--inception--git-workflow` (no commits on it at that moment); Orca kept tracking the worktree
  by path. This contradicts R2 (worktree directory name) and the verification step of the Orca provider decision.
- `aidlc-gate init` records `base_commit` as `HEAD` of the bolt worktree at the moment of `init`
  (`integrations/specsmd/src/gate/loop/commands-lifecycle.ts`), after the bolt branch exists and possibly after
  stage commits.
