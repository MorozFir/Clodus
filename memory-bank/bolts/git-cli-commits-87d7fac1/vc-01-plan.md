---
stage: plan
bolt: git-cli-commits-87d7fac1
created: 2026-10-10T19:59:00Z
---

# Plan - git-cli

## Objective

Deliver message templates built from the diff (`src/git/messages/`), `aidlc-git commit`, `aidlc-git integrate`
(`--no-ff` merge in the topic worktree, recorded `integrated_commit`, removal through the provider, safe branch
deletion, conflict abort) and the status sources of `aidlc-git status` (all worktrees and work-branch tips). The plan
also contains plan f-a915 of bolt git-cli-worktrees-87d7fac1 (rollback after a failed state write) for `integrate`, and
the follow-ups f-1a6ecc0d7103, f-726d6702ab5f and f-be8194e0c0a4 of that bolt (status). f-a00e13665805 is covered only
for `status`; its `bolt start` message lives in `start.ts`, which is not an owned path (see "Loop Overrides").
Stories: render-message-templates, commit-stage-artifacts, integrate-work-branch, status-worktree-sources.

## Criteria

Copied verbatim from the story files. Edge cases: the stories have none; `#EC-n` are added by this plan (not verbatim)
and are marked as such.

### render-message-templates

- `render-message-templates#AC-1`: **Given** stage `implement` of bolt `git-cli-naming-87d7fac1` in unit `git-cli`, **When** the stage template renders, **Then** `docs(git-cli): record stage implement of bolt git-cli-naming-87d7fac1` with a body listing every staged path of `git diff --cached --name-status` with its change kind, grouped by module
- `render-message-templates#AC-2`: **Given** bolt completion, **When** it renders, **Then** `docs(git-cli): complete bolt <bolt-id>`
- `render-message-templates#AC-3`: **Given** integration of a bolt or stage, **When** it renders, **Then** `merge(<intent-id>): integrate bolt <bolt-id>` / `integrate stage <stage>` with paths grouped by module
- `render-message-templates#AC-4`: **Given** an MR/PR, **When** it renders, **Then** sections Summary, Changes per module, Breaking changes, Verification
- `render-message-templates#AC-5`: **Given** any rendered message, **When** it is validated, **Then** `validateCommitMessage` passes
- `render-message-templates#AC-6`: **Given** a merge of a work branch, **When** the integration message renders, **Then** its body lists exactly the paths of `git diff --name-status <topic>...<branch>`
- `render-message-templates#AC-7`: **Given** a summary of any length, **When** a message renders, **Then** it is not truncated
- `render-message-templates#EC-1` (plan): a path with a control character (newline, carriage return, tab, escape) -> rendered quoted on one body line (`JSON.stringify`), no body line is injected by a file name
- `render-message-templates#EC-2` (plan): a path without a directory -> module `.`; module = the first two directory segments of the path (`docs/en/a.md` -> `docs/en`, `src/x.ts` -> `src`, `README.md` -> `.`); modules sorted by name, changes keep the order of the diff inside a module
- `render-message-templates#EC-3` (plan): a message that breaks the `commit:` rules (summary matches a `forbidden_patterns` entry, type of the template missing from `commit.types`, `commit.body_required` with an empty body) -> `assertValidMessage` throws a refusal (exit 3) that lists every problem of `validateCommitMessage`; the text is never returned
- `render-message-templates#EC-4` (plan): inception and operations stage commits and the integration record commit render `docs(<intent-id>): record stage <stage>` and `docs(<unit>): record integration of bolt <bolt-id>` / `docs(<intent-id>): record integration of stage <stage>`; the change kinds A, M, D and T are listed as given by git
- `render-message-templates#EC-5` (plan): an MR/PR without breaking changes or verification steps -> the sections are present and contain `None.`

### commit-stage-artifacts

- `commit-stage-artifacts#AC-1`: **Given** the recorded branch of the bolt is checked out with changes in stage paths, **When** it runs, **Then** a commit with the rendered message containing only those paths
- `commit-stage-artifacts#AC-2`: **Given** a protected branch or a branch other than the recorded one, **When** it runs, **Then** exit 3, nothing committed
- `commit-stage-artifacts#AC-3`: **Given** no changes in stage paths, **When** it runs, **Then** exit 3 `nothing to commit`
- `commit-stage-artifacts#AC-4`: **Given** changes outside stage paths, **When** it runs, **Then** they stay uncommitted and are listed as a warning
- `commit-stage-artifacts#EC-1` (plan): detached HEAD, an unknown bolt, a bolt whose `intent` differs from `--intent`, or a bolt (inception: intent) without a recorded `git.branch` (`inception_branch`) -> exit 3 naming the cause, nothing committed
- `commit-stage-artifacts#EC-2` (plan): `--stage` other than `inception` / `operations` without `--bolt`, a `--stage` that is not a kebab-case slug with `--bolt`, an empty `--summary`, a missing option, an invalid id -> exit 2 (usage)
- `commit-stage-artifacts#EC-3` (plan): the rendered message fails validation (EC-3 of the templates) -> exit 3 with the problems, the index and the history are unchanged
- `commit-stage-artifacts#EC-4` (plan): files already staged outside the stage paths -> not committed, still staged, listed in the warning of AC-4
- `commit-stage-artifacts#EC-5` (plan): an `owned_paths` entry of `bolt.md` that is absolute, contains a `..` segment, starts with `:` or `-` or contains a NUL -> exit 3 naming the entry, nothing staged
- `commit-stage-artifacts#EC-6` (plan): `--stage complete` with `--bolt` renders the completion message (AC-2 of the templates) and adds `requirements.md` of the intent to the stage paths; the stage paths of a construction stage are the bolt directory, the `owned_paths` and the unit directory (`memory-bank/intents/<intent>/units/<unit>/`); of inception and operations the intent directory
- `commit-stage-artifacts#EC-7` (plan): the committed message equals the rendered message byte for byte (no cleanup of `#` lines; `git commit --cleanup=verbatim`)

### integrate-work-branch

- `integrate-work-branch#AC-1`: **Given** a clean work worktree and a clean topic worktree, **When** it runs, **Then** `git merge --no-ff` in the topic worktree with the rendered message; `integrated_commit` recorded; worktree removed by its provider; branch deleted
- `integrate-work-branch#AC-2`: **Given** a merge conflict, **When** it runs, **Then** `git merge --abort`, topic worktree clean on the pre-merge commit, exit 6 listing the conflicting files
- `integrate-work-branch#AC-3`: **Given** a dirty work worktree or topic worktree, **When** it runs, **Then** exit 3, nothing merged
- `integrate-work-branch#AC-4`: **Given** `bolt_integration: pr`, **When** it runs, **Then** no merge; title and body prepared for an MR/PR to the topic branch
- `integrate-work-branch#AC-5`: **Given** the branch is not an ancestor of the topic after the merge, **When** removal is attempted, **Then** nothing is deleted, exit 1
- `integrate-work-branch#EC-1` (plan): both or neither of `--stage` and `--bolt`, `--stage` other than `inception` / `operations`, an invalid id -> exit 2 (usage)
- `integrate-work-branch#EC-2` (plan): the work branch (recorded `git.branch` / `<stage>_branch`, else the name built from the topic, stage, bolt and intent) does not exist, or `git worktree list` has no worktree for it, or the bolt belongs to another intent -> exit 3 naming the cause, nothing merged
- `integrate-work-branch#EC-3` (plan): the recorded topic worktree is not registered for the topic branch (missing, other branch) -> exit 3; the merge always runs in the registered topic worktree, whatever the current directory is
- `integrate-work-branch#EC-4` (plan): `git diff --name-status <topic>...<branch>` is empty -> exit 3 `nothing to integrate`, nothing merged or removed
- `integrate-work-branch#EC-5` (plan): `git merge` fails without a conflict (for example a hook refuses the message) -> a started merge is aborted, the topic worktree is clean on the pre-merge commit, exit 3 with the git output
- `integrate-work-branch#EC-6` (plan, f-a915): writing `integrated_commit`, the git event or the record commit fails after the merge -> the topic worktree is reset to the pre-merge commit (the merge and the partial record are gone), the work branch and worktree are kept, exit 1 with the cause; the reset happens only when `HEAD` is the merge commit or the record commit made by this run
- `integrate-work-branch#EC-7` (plan): rerun after an interrupted run: `integrated_commit` recorded and contained in the topic, work branch still present -> no new merge, only the removal and the deletion, exit 0; recorded and the branch gone -> exit 3 `already integrated`
- `integrate-work-branch#EC-8` (plan): Orca provider: the removal deletes the branch itself -> no branch deletion is attempted afterwards and the run exits 0 (note of git-cli-foundation: `orca worktree rm` also deletes the branch)
- `integrate-work-branch#EC-9` (plan): stage integration (`--stage inception|operations`) records `<stage>_integrated_commit` in `requirements.md` and a git event in `<stage>-log.md`; bolt integration records `integrated_commit` in `bolt.md` and the event in `construction-log.md` of the unit; both are committed on the topic by one record commit (template EC-4) after the merge commit, `integrated_commit` is the merge commit
- `integrate-work-branch#EC-10` (plan): `--summary` (optional) becomes the first paragraph of the body; with `bolt_integration: pr` also `--breaking` and `--verification` (repeatable) fill the MR/PR sections; the PR mode writes nothing in any tree and requires a clean work worktree

### status-worktree-sources

- `status-worktree-sources#AC-1`: **Given** an intent whose bolt and stage work branches have uncommitted `git:` blocks in their own worktrees, **When** `aidlc-git status --intent <id>` runs from the topic worktree, **Then** every work branch is listed with provider, worktree and state, read from the worktrees of `git worktree list` and from the work-branch tips (current tree first)
- `status-worktree-sources#AC-2`: **Given** a work branch whose `bolt.md` on the topic tip has no `git.branch`, **When** status runs, **Then** its worktree is still reported, found through `git worktree list`
- `status-worktree-sources#AC-3`: **Given** `git rev-list` fails for a recorded branch, **When** status runs, **Then** the branch state is `unknown` with a warning naming the branch, not `unmerged`
- `status-worktree-sources#AC-4`: **Given** a bolt integrated by `aidlc-git integrate`, **When** status runs, **Then** the state `integrated` is decided by the recorded `integrated_commit`, not by ancestry alone
- `status-worktree-sources#EC-1` (plan): the merge target (remote base, topic) is missing or unreadable for a topic / stage entry -> state `unknown` with a warning naming the target, never `unmerged` (f-726d6702ab5f)
- `status-worktree-sources#EC-2` (plan): a branch without own commits whose start commit was merged into another branch that later reached the target -> `unmerged`, not `integrated` (f-be8194e0c0a4); a stage entry with `<stage>_integrated_commit` recorded -> `integrated`
- `status-worktree-sources#EC-3` (plan): the same bolt recorded in several sources -> the record of the current tree wins, then worktrees in the order of `git worktree list`, then branch tips; a non-null `integrated_commit` of any source counts
- `status-worktree-sources#EC-4` (plan): a worktree or tip whose `bolt.md` cannot be read or parsed -> a warning naming the source, the other sources are still reported (status never fails as a whole)
- `status-worktree-sources#EC-5` (plan): the state `unknown` is added to the JSON `state` enum and `warnings` (array of strings) to the JSON `result`; the warnings also go to stderr

## Scope

Profile: `ts`

- `production_globs`: profile default `integrations/specsmd/src/**/*.ts`. `integrations/specsmd/bin/aidlc-git` and
  `src/bin/aidlc-git.ts` are not changed (the entry point reads `gitCliSpec`); `package.json` is not changed.
- `test_globs`: profile defaults (`integrations/specsmd/**/*.test.ts`, `testdata/**`, `**/test-helpers.*`, `test/**`,
  `vitest.config.*`). Test data of this bolt: `integrations/specsmd/testdata/git-cli-commits-87d7fac1/**` if needed.
- `owned_paths` extension requested at CP-A: `integrations/specsmd/src/git/cli.ts`,
  `integrations/specsmd/src/git/cli.test.ts`, `integrations/specsmd/src/git/test-helpers.ts` (the commands are
  registered in `cli.ts`; the shared fixtures of `test-helpers.ts` get the helpers for work trees and merges). Existing
  tests of `status*.test.ts` that assert the old status behaviour are updated in place by the test author before the
  lock (procedural, reported at CP-B). Read-only reuse, no edit: `commands/common.ts`, `commands/start-context.ts`
  (`openEnvironment`, `ProviderSession`, `eventTimestamp`, `GitCliDeps`), `worktree/**` (`listGitWorktrees`,
  `providerFor`, `defaultGitRun`, `commitOf`, `FakeOrca`), `rules/commit-message.ts`, `rules/branch-names.ts`,
  `config/config.ts`, `state/**` helpers `writeGitBlock`, `appendGitEvent`.
- `stub_files` (declared in `bolt.md` `verification.stub_files`; each stub throws `NotImplementedError` and exports the
  names the tests import):
  - `integrations/specsmd/src/git/messages/changes.ts`
  - `integrations/specsmd/src/git/messages/diff.ts`
  - `integrations/specsmd/src/git/messages/templates.ts`
  - `integrations/specsmd/src/git/commands/commit.ts`
  - `integrations/specsmd/src/git/commands/commit-paths.ts`
  - `integrations/specsmd/src/git/commands/integrate.ts`
  - `integrations/specsmd/src/git/commands/integrate-resolve.ts`
  - `integrations/specsmd/src/git/cli.ts` (registers `commit` and `integrate`; the registration is the only change)
- Public interfaces touched:
  - `aidlc-git commit --intent <id> --stage <stage> [--bolt <id>] --summary <text>`; JSON `result`: `{ intent, bolt?,
    stage, branch, commit, paths: [{ kind, path }], warnings: string[] }`
  - `aidlc-git integrate --intent <id> (--stage inception|operations | --bolt <id>) [--summary <text>] [--breaking
    <text>]... [--verification <text>]...`; JSON `result` (local merge): `{ intent, target: { kind: "bolt"|"stage", id },
    mode: "local-merge", topic, branch, merge_commit, integrated_commit, record_commit, removed: true, paths }`; (pr):
    `{ mode: "pr", topic, branch, title, body }`; conflict: exit 6, `problems` and `result.conflicts: string[]`
  - `aidlc-git status` JSON: `state` gains `unknown`; `result.warnings`
  - `messages/changes.ts`: `type ChangeKind = "A"|"M"|"D"|"T"|"U"|"X"`; `interface Change { kind: ChangeKind; path: string }`;
    `parseNameStatus(output: string): Change[]` (input of `git diff --name-status -z --no-renames`); `moduleOf(path)`;
    `groupByModule(changes): { module: string; changes: Change[] }[]`; `renderChangeList(changes): string`
  - `messages/diff.ts`: `stagedChanges(run, cwd, pathspecs)` (`git diff --cached --name-status -z --no-renames -- <pathspecs>`),
    `branchChanges(run, cwd, topic, branch)` (`git diff --name-status -z --no-renames <topic>...<branch>`)
  - `messages/templates.ts`: `renderBoltStageMessage`, `renderBoltCompletionMessage`, `renderIntentStageMessage`,
    `renderIntegrationMessage`, `renderIntegrationRecordMessage`, `renderPullRequest` (returns `{ title, body }`),
    `assertValidMessage(text, config): string`
  - `commands/commit-paths.ts`: `stagePaths({ kind, intent, unit?, bolt?, stage, ownedPaths }): string[]` and `toPathspec(entry)`
    (`:(top,glob)<entry>`; refuses unsafe entries)
  - `commands/integrate-resolve.ts`: `resolveWorkBranch(...)` and `resolveTopicWorktree(...)`: branch, worktree, provider, record
  - `commands/commit.ts`: `createCommitCommand(): CommandSpec`; `commands/integrate.ts`:
    `createIntegrateCommand(deps: GitCliDeps): CommandSpec`; `createGitCli` registers both
  - File formats: `requirements.md` `git:` gains `<stage>_integrated_commit` (`inception`, `operations`); `bolt.md`
    `git.integrated_commit` is written by `integrate`; git events `bolt-integrated` / `stage-integrated`

## Planned Traceability

Test names are fixed by the test author in `vc-02-test-plan.md`; files are planned.

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `render-message-templates#AC-1..4`, `#EC-1..5` | `src/git/messages/templates.test.ts`, `changes.test.ts` :: subjects, grouping, PR sections, quoting, rules | pure functions; `validateCommitMessage` with default and custom `commit:` rules |
| `render-message-templates#AC-5` | `templates.test.ts` :: every template passes `validateCommitMessage` | property test over summaries and paths |
| `render-message-templates#AC-6` | `src/git/messages/diff.test.ts` :: body of the integration message equals `git diff --name-status <topic>...<branch>` | temporary repository |
| `render-message-templates#AC-7` | `templates.test.ts` :: long and multi-line summaries are not truncated | property test |
| `commit-stage-artifacts#AC-1..4`, `#EC-1..7` | `src/git/commands/commit.test.ts` :: commit | temporary repository, real git, worktree of a bolt branch |
| `commit-stage-artifacts#EC-5`, `#EC-6` (paths) | `src/git/commands/commit-paths.test.ts` :: pathspecs | |
| `integrate-work-branch#AC-1..5`, `#EC-1..4`, `#EC-8..10` | `src/git/commands/integrate.test.ts` :: integrate | temporary repository, bare local remote, git provider and `FakeOrca` |
| `integrate-work-branch#EC-5..7` | `src/git/commands/integrate-recovery.test.ts` :: merge failure, rollback, rerun | hook that refuses a message; failing write via an unwritable log |
| `status-worktree-sources#AC-1..4`, `#EC-1..5` | `src/git/commands/status-sources.test.ts` :: status sources | existing `status*.test.ts` stay green except assertions changed by AC-3 / AC-4 |
| CLI registration | `src/git/cli.test.ts` :: help lists `commit` and `integrate` | |

No criterion is `manual`: Orca is covered by `FakeOrca`; the real `orca` binary is not started by any test. The removal
through the real Orca runtime (`orca worktree rm` deleting the branch) is left to a smoke run by the human at CP-C.

## Properties

- `render-message-templates#AC-1`: For any list of changes, the body of the rendered message SHALL contain every path of the list exactly once under its module, and no other path.
- `render-message-templates#AC-5`: For any summary without a forbidden pattern and any list of changes, every rendered message SHALL pass `validateCommitMessage` with the default rules.
- `render-message-templates#AC-7`: For any summary, the rendered message SHALL contain the trimmed summary unchanged.
- `render-message-templates#EC-1`: For any path, the rendered path SHALL occupy one body line.
- `render-message-templates#AC-6`: For any list of paths without NUL, `parseNameStatus` of the `-z` form of the list SHALL return the same kinds and paths.
- `integrate-work-branch#AC-3`: For any combination of a dirty work worktree and a dirty topic worktree, integration SHALL leave `HEAD` of the topic and the work branch unchanged.

## Security Surface

- Entry points: CLI arguments (`--intent`, `--stage`, `--bolt`, `--summary`, `--breaking`, `--verification`);
  `memory-bank/git.yaml` (`protected_branches`, `bolt_integration`, `commit:` rules, `remote`); frontmatter of
  `bolt.md` (`owned_paths`, `unit`, `intent`, `git.*`) and `requirements.md` (`git.*`); file names of the diff;
  stderr of git hooks.
- Trust boundaries: ids are validated (`assertIdentifier`) before they build any path or ref; `owned_paths` entries are
  untrusted pathspecs and are refused when absolute, with `..`, magic prefixes or a leading `-`; the recorded
  `topic_worktree`, `worktree` and `branch` values are checked against `git worktree list` before they are used as
  `cwd`; free text (summary, breaking, verification) and file names are untrusted message content.
- Sinks: `git add`, `git commit`, `git merge`, `git merge --abort`, `git reset --hard` (rollback of EC-6, only to the
  recorded pre-merge commit of a clean topic worktree), `git worktree remove` / `orca worktree rm`, `git branch -D`
  (argv arrays, no shell, `--` before pathspecs); commit messages written to a private temporary file (mode 0600,
  removed in `finally`); atomic writes of `bolt.md`, `requirements.md` and the logs; stdout / stderr.
- Destructive operations: worktree removal and branch deletion only after `merge-base --is-ancestor branch topic`
  succeeds; `reset --hard` only when the topic worktree was clean before the run and `HEAD` is a commit made by this run;
  no push, no remote operation, no `main` / `dev` access (protected branches are refused by `commit`; `integrate` merges
  only into the recorded topic branch and refuses a protected topic).
- Message injection: file names with control characters are quoted; text matching `commit.forbidden_patterns` (the
  attribution signatures) is refused by `assertValidMessage`.

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `owned_paths` of `bolt.md` | extended with `integrations/specsmd/src/git/cli.ts`, `integrations/specsmd/src/git/cli.test.ts`, `integrations/specsmd/src/git/test-helpers.ts` | the commands are registered in `gitCliSpec` (`cli.ts`, as in git-cli-worktrees-87d7fac1); the shared fixtures live in `test-helpers.ts` |
| `verification.stub_files` of `bolt.md` | the eight files of "Scope" (set before `aidlc-gate init`) | the init snapshot must contain them, otherwise the stubs have to be copied by hand (pitfall of git-cli-worktrees-87d7fac1) |

Not in scope by decision (recommended): `src/git/commands/start.ts` is not an owned path, so the `bolt start` /
`stage start` refusal text of f-a00e13665805 (`worktree (not recorded)`) and the start-time rollback of f-a915 stay
deferred; the CLI-level fix of the `status` part is covered by `status-worktree-sources#AC-2`. No other override:
`max_rounds` 3, coverage thresholds 0.8 / 0.75 of the project file.

## Domain Model

- StageChange: `{ kind, path }` from a name-status diff; a module is the first two directory segments of the path.
- Message: subject from the template (type `docs` for stage, completion and record commits, `merge` for integration),
  body = optional paragraph of the caller (summary; for integration `Merge <branch> into <topic>.` first) + the
  grouped change list. The caller reads the diff and supplies the summary; the tool never invents wording.
- Integration record: a second commit on the topic (`docs(...): record integration of ...`) holds `integrated_commit`,
  because the merge commit cannot contain its own id. `integrated_commit` is the merge commit.
- Invariants:
  - a failed `commit` leaves history and index as before;
  - a failed `integrate` leaves the topic on the pre-merge commit and the work branch and worktree in place, except
    after a complete merge + record, where only the removal may remain to be retried (EC-7);
  - nothing is removed or deleted before `merge-base --is-ancestor branch topic` succeeded.
- Decisions of the plan (recommended, confirmed at CP-A):
  - stage commits use the fixed subject of the story; the summary of the caller is the first body paragraph;
  - completion is `--stage complete` with `--bolt` (no extra flag);
  - the stage paths of construction include the unit directory (construction log, stories, unit brief) and, for
    `complete`, the intent `requirements.md` (the paths `bolt-complete.cjs` writes);
  - `git diff` runs with `--no-renames` and `-z`, so a rename is listed as `D` + `A` and names are exact;
  - the work branch and its worktree are found from the recorded `git:` block of the work tree, else by the branch name
    built per FR-4 and `git worktree list`; the provider is the recorded one, `git` when none is recorded;
  - `integrate` in `pr` mode returns the title and body in the result and the text output; no file is written.

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist. Decisions that constrain this bolt: `CLAUDE.md` sections 1-4
and 7, intent requirements FR-8, FR-9, FR-13, FR-14, FR-15, FR-21 and A7, A8, the exit-code table `GIT_EXIT` (REFUSED 3,
CONFLICT 6, ERROR 1), the CP-C dispositions of git-cli-worktrees-87d7fac1 (follow-ups listed above) and the note of
git-cli-foundation-87d7fac1 that `orca worktree rm` also deletes the branch.
