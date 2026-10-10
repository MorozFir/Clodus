---
stage: test
bolt: git-cli-worktrees-87d7fac1
created: 2026-10-10T17:30:00Z
---

# Test Plan - git-cli

## Summary

189 new tests in 10 new test files plus the additions to `src/gate/loop/commands-lifecycle.test.ts` (7 tests), 4 fast-check
property tests, 0 manual criteria. All 41 criteria of `vc-01-plan.md` are covered (the six stories and
`follow-up-worktrees#AC-1..7`). Test helpers: `src/git/worktree/test-helpers.ts` (`FakeOrca`, `recordingGit`) and
additions to `src/git/test-helpers.ts` (`runGitCli` takes `deps`, `advanceRemote`, `worktreeList`, `worktreeOf`,
`hasBranch`, `localBranches`, `eventRows`, `makeRealTempDir`). Parameterized cases use `it.each` with a `label` field.
Tests use temporary repositories with a bare local remote and real git; Orca is `FakeOrca` (it creates the branch
`<account>/<sanitized name>` and the directory with `/` and `--` replaced by `-`, records calls, `remove` also deletes the
branch; modes `exact-name`, `own-commit`, `other-head`, `fail`, unreachable, status error). The real `orca` binary is never
started; the argv and the JSON shape of the real client are checked against a fake process runner. `id check` fetch
failures use a `git` wrapper script placed first in `PATH`.

Red run (against the stubs, in a scratch copy of the package): 194 failed (124 with the sentinel `NotImplementedError`,
70 on an assertion), 0 of the new tests passed; the existing tests of `commands-lifecycle.test.ts` stay green.
The tests were also run against a throwaway reference implementation in the scratch copy: all new tests passed, as did the
existing `src/git` tests; the reference is not part of this change.

Interface choices fixed by the tests:

- `createGitCli(deps?: GitCliDeps)` (new, in `cli.ts`; `gitCliSpec = createGitCli()`), `GitCliDeps { orca?: OrcaClient; now?: () => Date }`
  in `commands/start-context.ts`. `runGitCli(cwd, argv, env, deps)` injects `FakeOrca` and a fixed clock. The default is the real
  client (`createOrcaClient`); tests always inject `FakeOrca`.
- `WorktreeProvider.create({ branch, base, parent? })` returns `{ provider, branch, worktree, base_commit }`;
  `remove(record, { target })`; `list()` returns `{ path, branch | null, head }`. Refusals have `exitCode` 3.
- `createGitProvider({ root, worktreeRoot, git? })`, `createOrcaProvider({ root, orca, git? })`, `git` is a `GitRun` runner
  recorded by the tests (the Orca provider must not call `git branch -m` when the names are equal).
- `OrcaClient { status(); create({ name, baseBranch, parentBranch? }) -> { path, branch, head }; remove(path); list() }`;
  `createOrcaClient({ exec?, cwd? })` runs `orca status --json`, `orca worktree create --name N --base-branch B
  [--parent-worktree branch:P] --json`, `orca worktree rm --worktree path:<path> --json`, `orca worktree list --json`; output
  `{"ok":true,"result":{...}}` with `result.runtime.reachable`, `result.worktree`, `result.worktrees`, branches as `refs/heads/...`.
  The JSON shape is taken from `orca status --json`; the shape of `create` is an assumption left to the smoke run at CP-C.
- `selectProvider({ config, orca, root }) -> { provider, fallback? }`; `providerFor(name, { config, orca, root })` returns the
  provider that created a recorded worktree. The git provider directory is `worktree_root ?? dirname(root)`.
- `assertRefName(name, what)` (exit 3) and `assertConfigRefName(value, key)` (exit 7, `GitConfigError`), both async.
- State: `readGitBlock(file)` returns the `git` map or `undefined`; `writeGitBlock(file, patch)` merges keys (values
  string or null), creates the file (and directories) when absent; `appendGitEvent(logFile, { timestamp, event, branch,
  worktree, commit })` adds a row (created when absent, new table appended at the end). Event name for a creation is
  `branch-created`; timestamp `YYYY-MM-DDTHH:MM:SSZ` from the injected clock.
- `requirements.md` `git:` block gets, besides the keys of FR-14, `inception_worktree`, `operations_worktree` and `provider`
  (additive keys needed by `stage start` EC-1 and by `status`). `topic start` and `stage start` write it in the new worktree
  (uncommitted); `bolt start` writes the block of `bolt.md` and the event of
  `memory-bank/intents/<intent>/units/<unit>/construction-log.md` in the new worktree. Stage events go to `<stage>-log.md`.
- `bolt start <bolt-id>` reads `bolt.md` and `requirements.md` from the current tree, the tip from `refs/heads/<git.topic_branch>`
  and the `integrated_commit` of required bolts from their `bolt.md`; Orca parent is the topic branch.
- `status`: JSON `result.intents[]` as in the plan; topic, inception, operations entries are `{ branch, worktree, provider, state }`
  or null; bolts of a legacy intent are listed with state `legacy`; text output has a line per branch with state, provider,
  branch and worktree. Bolt state precedence: `integrated`, then `missing`, then `unmerged`.
- `aidlc-gate init`: refusals are exit 3 (`ConditionError`) with the reason.
- Fixtures use a single space before inline comments in frontmatter, because `FrontmatterDocument` normalizes that padding.

## Tests

- `integrations/specsmd/src/git/worktree/refs.test.ts` - accepted and refused ref names, exit 3 and exit 7, property over refused strings (follow-up-worktrees AC-5).
- `integrations/specsmd/src/git/worktree/orca-client.test.ts` - argv and parsing of the real client with a fake runner (worktree-provider-orca-git AC-1, AC-4, AC-5).
- `integrations/specsmd/src/git/worktree/git-provider.test.ts` - create, path conflict, removal after the ancestor check, property for both providers (worktree-provider-orca-git AC-4, AC-5, EC-2, EC-3; follow-up-worktrees AC-5).
- `integrations/specsmd/src/git/worktree/orca-provider.test.ts` - Orca call, rename, verification failures, removal (worktree-provider-orca-git AC-1, AC-2, AC-3, AC-5, EC-1, EC-3).
- `integrations/specsmd/src/git/worktree/select.test.ts` - provider selection, fallback reason, provider lookup for removal (worktree-provider-orca-git AC-1, AC-4, AC-5).
- `integrations/specsmd/src/git/state/git-state.test.ts` - git block reading and atomic writing, property for other keys and comments (record-git-state AC-1, AC-2).
- `integrations/specsmd/src/git/state/git-events.test.ts` - git events table (record-git-state AC-3, EC-1).
- `integrations/specsmd/src/git/commands/start.test.ts` - topic, stage and bolt start through the CLI, fallback, ref names (start-topic-branch, start-stage-and-bolt-branches, worktree-provider-orca-git AC-3/AC-4, follow-up-worktrees AC-1, AC-5).
- `integrations/specsmd/src/git/commands/status.test.ts` - status text and JSON (report-git-status AC-1..AC-4, EC-1).
- `integrations/specsmd/src/git/ids/check-worktrees-findings.test.ts` - hashed bolt matching, recorded blocks, fetch warnings, property (follow-up-worktrees AC-2, AC-3, AC-4, AC-6, AC-7).
- `integrations/specsmd/src/gate/loop/commands-lifecycle.test.ts` - init with the git block (gate-init-base-commit AC-1..AC-3, EC-1), appended.
- `integrations/specsmd/src/git/worktree/test-helpers.ts`, `integrations/specsmd/src/git/test-helpers.ts` - helpers.

## Amendments of earlier tests

None. The existing tests of `cli.test.ts`, `check.test.ts` and `check-findings.test.ts` pass unchanged against the reference
behavior of the follow-ups. `src/git/test-helpers.ts` changed only by `runGitCli` taking an optional `deps` argument and by added helpers.
Planned tests for criteria already satisfied by existing code were written so that the new behavior is what fails
(gate-init-base-commit AC-3 and EC-1 partial block run next to a bolt with a recorded base).

## Stubs

Stubs are in the scratch copy and wait for `stub_files` in the loop configuration (see the coordinator note); each body
raises `NotImplementedError`, types are real:

- `src/git/worktree/types.ts` - types only.
- `src/git/worktree/refs.ts`, `git-provider.ts`, `orca-client.ts`, `orca-provider.ts`, `select.ts` - functions raising the sentinel.
- `src/git/state/git-state.ts`, `git-events.ts` - functions raising the sentinel.
- `src/git/commands/start-context.ts` - `GitCliDeps`; `start.ts`, `status.ts` - commands registered with options only, bodies raise the sentinel.
- `src/git/cli.ts` - `createGitCli(deps)`, `gitCliSpec = createGitCli()`, registers `topic`, `stage`, `bolt`, `status`.

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "follow-up-worktrees#AC-1":
    tests:
      - "integrations/specsmd/src/git/commands/start.test.ts::bolt start > follow-up-worktrees AC-1 a bolt whose hash differs from its intent is refused with exit 3 and no branch name is produced"
  "follow-up-worktrees#AC-2":
    tests:
      - "integrations/specsmd/src/git/ids/check-worktrees-findings.test.ts::id check of a hashed bolt with an intent of another hash > follow-up-worktrees AC-2 checkId refuses a --intent whose hash differs from the hash of the bolt id with exit 2 naming both hashes"
      - "integrations/specsmd/src/git/ids/check-worktrees-findings.test.ts::id check of a hashed bolt with an intent of another hash > follow-up-worktrees AC-2 aidlc-git id check --kind bolt with a foreign --intent exits 2 and names both hashes instead of printing free"
  "follow-up-worktrees#AC-3":
    tests:
      - "integrations/specsmd/src/git/ids/check-worktrees-findings.test.ts::id check of a hashed bolt matches only its work branch > follow-up-worktrees AC-3 'a topic branch named like the bolt id' is not reported, with and without --intent"
      - "integrations/specsmd/src/git/ids/check-worktrees-findings.test.ts::id check of a hashed bolt matches only its work branch > follow-up-worktrees AC-3 'an inception branch of an intent name…' is not reported, with and without --intent"
      - "integrations/specsmd/src/git/ids/check-worktrees-findings.test.ts::id check of a hashed bolt matches only its work branch > follow-up-worktrees AC-3 'an operations branch of an intent nam…' is not reported, with and without --intent"
      - "integrations/specsmd/src/git/ids/check-worktrees-findings.test.ts::id check of a hashed bolt matches only its work branch > follow-up-worktrees AC-3 'an inception branch whose topic conta…' is not reported, with and without --intent"
      - "integrations/specsmd/src/git/ids/check-worktrees-findings.test.ts::id check of a hashed bolt matches only its work branch > follow-up-worktrees AC-3 'an operations branch whose topic cont…' is not reported, with and without --intent"
      - "integrations/specsmd/src/git/ids/check-worktrees-findings.test.ts::id check of a hashed bolt matches only its work branch > follow-up-worktrees AC-3 'a construction branch of another bolt…' is not reported, with and without --intent"
      - "integrations/specsmd/src/git/ids/check-worktrees-findings.test.ts::id check of a hashed bolt matches only its work branch > follow-up-worktrees AC-3 a remote-tracking inception branch whose topic contains the bolt segment is not reported"
      - "integrations/specsmd/src/git/ids/check-worktrees-findings.test.ts::id check of a hashed bolt matches only its work branch > follow-up-worktrees AC-3 a worktree branch of an operations stage whose topic contains the bolt segment is not reported"
      - "integrations/specsmd/src/git/ids/check-worktrees-findings.test.ts::id check of a hashed bolt matches only its work branch > follow-up-worktrees AC-3 property: a branch without the shape <topic>--construction--<segment>--<intent> is not reported as the work branch of a hashed bolt"
  "follow-up-worktrees#AC-4":
    tests:
      - "integrations/specsmd/src/git/ids/check-worktrees-findings.test.ts::id check of a hashed bolt through the recorded git blocks > follow-up-worktrees AC-4 the branch recorded in the bolt.md of the current tree is reported as a local branch by exact name"
      - "integrations/specsmd/src/git/ids/check-worktrees-findings.test.ts::id check of a hashed bolt through the recorded git blocks > follow-up-worktrees AC-4 the branch recorded in the bolt.md of origin/dev is reported as a remote branch after the fetch"
      - "integrations/specsmd/src/git/ids/check-worktrees-findings.test.ts::id check of a hashed bolt through the recorded git blocks > follow-up-worktrees AC-4 the branch recorded in the bolt.md of another branch tree is reported as a worktree by exact name"
  "follow-up-worktrees#AC-5":
    tests:
      - "integrations/specsmd/src/git/commands/start.test.ts::ref names of topic start > follow-up-worktrees AC-5 base_branch with 'a trailing slash' exits 7 naming the key and creates nothing"
      - "integrations/specsmd/src/git/commands/start.test.ts::ref names of topic start > follow-up-worktrees AC-5 base_branch with 'a double dot' exits 7 naming the key and creates nothing"
      - "integrations/specsmd/src/git/commands/start.test.ts::ref names of topic start > follow-up-worktrees AC-5 base_branch with 'a double slash' exits 7 naming the key and creates nothing"
      - "integrations/specsmd/src/git/commands/start.test.ts::ref names of topic start > follow-up-worktrees AC-5 base_branch with 'a .lock suffix' exits 7 naming the key and creates nothing"
      - "integrations/specsmd/src/git/commands/start.test.ts::ref names of topic start > follow-up-worktrees AC-5 base_branch with 'a trailing dot' exits 7 naming the key and creates nothing"
      - "integrations/specsmd/src/git/commands/start.test.ts::ref names of topic start > follow-up-worktrees AC-5 remote with 'a trailing slash' exits 7 naming the key and creates nothing"
      - "integrations/specsmd/src/git/commands/start.test.ts::ref names of topic start > follow-up-worktrees AC-5 remote with 'a double dot' exits 7 naming the key and creates nothing"
      - "integrations/specsmd/src/git/commands/start.test.ts::ref names of topic start > follow-up-worktrees AC-5 remote with 'a double slash' exits 7 naming the key and creates nothing"
      - "integrations/specsmd/src/git/commands/start.test.ts::ref names of topic start > follow-up-worktrees AC-5 remote with 'a .lock suffix' exits 7 naming the key and creates nothing"
      - "integrations/specsmd/src/git/commands/start.test.ts::ref names of topic start > follow-up-worktrees AC-5 remote with 'a trailing dot' exits 7 naming the key and creates nothing"
      - "integrations/specsmd/src/git/commands/start.test.ts::bolt start > follow-up-worktrees AC-5 bolt start with base_branch with 'a trailing slash' exits 7 naming the key and creates nothing"
      - "integrations/specsmd/src/git/commands/start.test.ts::bolt start > follow-up-worktrees AC-5 bolt start with base_branch with 'a double dot' exits 7 naming the key and creates nothing"
      - "integrations/specsmd/src/git/commands/start.test.ts::bolt start > follow-up-worktrees AC-5 bolt start with base_branch with 'a double slash' exits 7 naming the key and creates nothing"
      - "integrations/specsmd/src/git/commands/start.test.ts::bolt start > follow-up-worktrees AC-5 bolt start with base_branch with 'a .lock suffix' exits 7 naming the key and creates nothing"
      - "integrations/specsmd/src/git/commands/start.test.ts::bolt start > follow-up-worktrees AC-5 bolt start with base_branch with 'a trailing dot' exits 7 naming the key and creates nothing"
      - "integrations/specsmd/src/git/commands/start.test.ts::stage start > follow-up-worktrees AC-5 stage start with base_branch with 'a trailing slash' exits 7 naming the key and creates nothing"
      - "integrations/specsmd/src/git/commands/start.test.ts::stage start > follow-up-worktrees AC-5 stage start with base_branch with 'a double dot' exits 7 naming the key and creates nothing"
      - "integrations/specsmd/src/git/commands/start.test.ts::stage start > follow-up-worktrees AC-5 stage start with base_branch with 'a double slash' exits 7 naming the key and creates nothing"
      - "integrations/specsmd/src/git/commands/start.test.ts::stage start > follow-up-worktrees AC-5 stage start with base_branch with 'a .lock suffix' exits 7 naming the key and creates nothing"
      - "integrations/specsmd/src/git/commands/start.test.ts::stage start > follow-up-worktrees AC-5 stage start with base_branch with 'a trailing dot' exits 7 naming the key and creates nothing"
      - "integrations/specsmd/src/git/worktree/git-provider.test.ts::git provider create > follow-up-worktrees AC-5 a branch name that git refuses is rejected before the directory and the branch are created"
      - "integrations/specsmd/src/git/worktree/refs.test.ts::assertRefName > follow-up-worktrees AC-5 the name 'dev' that git accepts is returned unchanged"
      - "integrations/specsmd/src/git/worktree/refs.test.ts::assertRefName > follow-up-worktrees AC-5 the name 'origin' that git accepts is returned unchanged"
      - "integrations/specsmd/src/git/worktree/refs.test.ts::assertRefName > follow-up-worktrees AC-5 the name 'feature/git-workflow--inception--git-workflow-87d7fac1' that git accepts is returned unchanged"
      - "integrations/specsmd/src/git/worktree/refs.test.ts::assertRefName > follow-up-worktrees AC-5 the name 'release/1.2.0' that git accepts is returned unchanged"
      - "integrations/specsmd/src/git/worktree/refs.test.ts::assertRefName > follow-up-worktrees AC-5 the name 'a.b' that git accepts is returned unchanged"
      - "integrations/specsmd/src/git/worktree/refs.test.ts::assertRefName > follow-up-worktrees AC-5 the name with 'trailing slash' is refused with exit 3 naming what was checked"
      - "integrations/specsmd/src/git/worktree/refs.test.ts::assertRefName > follow-up-worktrees AC-5 the name with 'double dot' is refused with exit 3 naming what was checked"
      - "integrations/specsmd/src/git/worktree/refs.test.ts::assertRefName > follow-up-worktrees AC-5 the name with 'double slash' is refused with exit 3 naming what was checked"
      - "integrations/specsmd/src/git/worktree/refs.test.ts::assertRefName > follow-up-worktrees AC-5 the name with '.lock suffix' is refused with exit 3 naming what was checked"
      - "integrations/specsmd/src/git/worktree/refs.test.ts::assertRefName > follow-up-worktrees AC-5 the name with '.lock suffix of a component' is refused with exit 3 naming what was checked"
      - "integrations/specsmd/src/git/worktree/refs.test.ts::assertRefName > follow-up-worktrees AC-5 the name with 'trailing dot' is refused with exit 3 naming what was checked"
      - "integrations/specsmd/src/git/worktree/refs.test.ts::assertRefName > follow-up-worktrees AC-5 the name with 'empty name' is refused with exit 3 naming what was checked"
      - "integrations/specsmd/src/git/worktree/refs.test.ts::assertRefName > follow-up-worktrees AC-5 the name with 'space' is refused with exit 3 naming what was checked"
      - "integrations/specsmd/src/git/worktree/refs.test.ts::assertRefName > follow-up-worktrees AC-5 the name with 'leading dash' is refused with exit 3 naming what was checked"
      - "integrations/specsmd/src/git/worktree/refs.test.ts::assertRefName > follow-up-worktrees AC-5 the name with 'tilde' is refused with exit 3 naming what was checked"
      - "integrations/specsmd/src/git/worktree/refs.test.ts::assertRefName > follow-up-worktrees AC-5 the name with 'colon' is refused with exit 3 naming what was checked"
      - "integrations/specsmd/src/git/worktree/refs.test.ts::assertRefName > follow-up-worktrees AC-5 the name with 'leading slash' is refused with exit 3 naming what was checked"
      - "integrations/specsmd/src/git/worktree/refs.test.ts::assertRefName > follow-up-worktrees AC-5 the name with 'component with leading dot' is refused with exit 3 naming what was checked"
      - "integrations/specsmd/src/git/worktree/refs.test.ts::assertRefName > follow-up-worktrees AC-5 property: any string that git check-ref-format --branch refuses is rejected"
      - "integrations/specsmd/src/git/worktree/refs.test.ts::assertConfigRefName > follow-up-worktrees AC-5 the configuration value with 'trailing slash' is refused with exit 7 naming the key"
      - "integrations/specsmd/src/git/worktree/refs.test.ts::assertConfigRefName > follow-up-worktrees AC-5 the configuration value with 'double dot' is refused with exit 7 naming the key"
      - "integrations/specsmd/src/git/worktree/refs.test.ts::assertConfigRefName > follow-up-worktrees AC-5 the configuration value with 'double slash' is refused with exit 7 naming the key"
      - "integrations/specsmd/src/git/worktree/refs.test.ts::assertConfigRefName > follow-up-worktrees AC-5 the configuration value with '.lock suffix' is refused with exit 7 naming the key"
      - "integrations/specsmd/src/git/worktree/refs.test.ts::assertConfigRefName > follow-up-worktrees AC-5 the configuration value with '.lock suffix of a component' is refused with exit 7 naming the key"
      - "integrations/specsmd/src/git/worktree/refs.test.ts::assertConfigRefName > follow-up-worktrees AC-5 the configuration value with 'trailing dot' is refused with exit 7 naming the key"
      - "integrations/specsmd/src/git/worktree/refs.test.ts::assertConfigRefName > follow-up-worktrees AC-5 the configuration value with 'space' is refused with exit 7 naming the key"
      - "integrations/specsmd/src/git/worktree/refs.test.ts::assertConfigRefName > follow-up-worktrees AC-5 the configuration value with 'leading dash' is refused with exit 7 naming the key"
      - "integrations/specsmd/src/git/worktree/refs.test.ts::assertConfigRefName > follow-up-worktrees AC-5 the configuration value with 'tilde' is refused with exit 7 naming the key"
      - "integrations/specsmd/src/git/worktree/refs.test.ts::assertConfigRefName > follow-up-worktrees AC-5 the configuration value with 'colon' is refused with exit 7 naming the key"
      - "integrations/specsmd/src/git/worktree/refs.test.ts::assertConfigRefName > follow-up-worktrees AC-5 the configuration value with 'leading slash' is refused with exit 7 naming the key"
      - "integrations/specsmd/src/git/worktree/refs.test.ts::assertConfigRefName > follow-up-worktrees AC-5 the configuration value with 'component with leading dot' is refused with exit 7 naming the key"
      - "integrations/specsmd/src/git/worktree/refs.test.ts::assertConfigRefName > follow-up-worktrees AC-5 a valid configuration value is returned unchanged"
  "follow-up-worktrees#AC-6":
    tests:
      - "integrations/specsmd/src/git/ids/check-worktrees-findings.test.ts::fetch warnings of id check > follow-up-worktrees AC-6 a fetch that exits non-zero with empty stderr is reported as exit <status>"
      - "integrations/specsmd/src/git/ids/check-worktrees-findings.test.ts::fetch warnings of id check > follow-up-worktrees AC-6 a fetch that is killed by a signal is reported with the signal"
      - "integrations/specsmd/src/git/ids/check-worktrees-findings.test.ts::fetch warnings of id check > follow-up-worktrees AC-6 aidlc-git id check prints the exit status of a silent fetch failure on stderr"
  "follow-up-worktrees#AC-7":
    tests:
      - "integrations/specsmd/src/git/ids/check-worktrees-findings.test.ts::fetch warnings of id check > follow-up-worktrees AC-7 a failed fetch warns with git fetch --prune <remote> failed (<reason>), remote state may be stale"
      - "integrations/specsmd/src/git/ids/check-worktrees-findings.test.ts::fetch warnings of id check > follow-up-worktrees AC-7 --no-fetch warns that the fetch was skipped and the status stays free"
      - "integrations/specsmd/src/git/ids/check-worktrees-findings.test.ts::fetch warnings of id check > follow-up-worktrees AC-7 aidlc-git id check --no-fetch exits 0 for a free id and warns on stderr and in the JSON result"
      - "integrations/specsmd/src/git/ids/check-worktrees-findings.test.ts::fetch warnings of id check > follow-up-worktrees AC-7 --no-fetch keeps the status computed from the other sources: a taken id stays taken"
  "gate-init-base-commit#AC-1":
    tests:
      - "integrations/specsmd/src/gate/loop/commands-lifecycle.test.ts::init with the git block of bolt.md (gate-init-base-commit) > gate-init-base-commit AC-1 the loop base_commit equals git.base_commit when HEAD descends from it on git.branch"
  "gate-init-base-commit#AC-2":
    tests:
      - "integrations/specsmd/src/gate/loop/commands-lifecycle.test.ts::init with the git block of bolt.md (gate-init-base-commit) > gate-init-base-commit AC-2 init refuses with exit 3 when HEAD does not descend from git.base_commit"
      - "integrations/specsmd/src/gate/loop/commands-lifecycle.test.ts::init with the git block of bolt.md (gate-init-base-commit) > gate-init-base-commit AC-2 init refuses with exit 3 naming both branches when the current branch differs from git.branch"
  "gate-init-base-commit#AC-3":
    tests:
      - "integrations/specsmd/src/gate/loop/commands-lifecycle.test.ts::init with the git block of bolt.md (gate-init-base-commit) > gate-init-base-commit AC-3 a bolt.md without a git block keeps HEAD as the base while a recorded bolt of the same repository takes its git.base_commit"
  "gate-init-base-commit#EC-1":
    tests:
      - "integrations/specsmd/src/gate/loop/commands-lifecycle.test.ts::init with the git block of bolt.md (gate-init-base-commit) > gate-init-base-commit EC-1 a git.base_commit that is not an object of the repository is refused with exit 3"
      - "integrations/specsmd/src/gate/loop/commands-lifecycle.test.ts::init with the git block of bolt.md (gate-init-base-commit) > gate-init-base-commit EC-1 a detached HEAD is refused with exit 3 when git.base_commit and git.branch are recorded"
      - "integrations/specsmd/src/gate/loop/commands-lifecycle.test.ts::init with the git block of bolt.md (gate-init-base-commit) > gate-init-base-commit EC-1 a git block without base_commit keeps HEAD whatever branch it names, next to a recorded bolt that takes git.base_commit"
  "record-git-state#AC-1":
    tests:
      - "integrations/specsmd/src/git/state/git-state.test.ts::readGitBlock > record-git-state AC-1 a file without a git block reads as undefined (legacy artifact)"
      - "integrations/specsmd/src/git/state/git-state.test.ts::readGitBlock > record-git-state AC-1 the keys of a bolt block are read with null for an empty value"
      - "integrations/specsmd/src/git/state/git-state.test.ts::readGitBlock > record-git-state AC-1 a missing file is an error"
      - "integrations/specsmd/src/git/state/git-state.test.ts::writeGitBlock > record-git-state AC-1 the requirements keys are set and read back"
      - "integrations/specsmd/src/git/state/git-state.test.ts::writeGitBlock > record-git-state AC-1 the bolt keys are set and read back"
      - "integrations/specsmd/src/git/state/git-state.test.ts::writeGitBlock > record-git-state AC-1 a block added to a file keeps the original header and body bytes before it"
      - "integrations/specsmd/src/git/state/git-state.test.ts::writeGitBlock > record-git-state AC-1 a missing file is created with a frontmatter that holds only the block"
  "record-git-state#AC-2":
    tests:
      - "integrations/specsmd/src/git/state/git-state.test.ts::writeGitBlock > record-git-state AC-2 other keys, comments and blank lines keep their bytes when the block is added"
      - "integrations/specsmd/src/git/state/git-state.test.ts::writeGitBlock > record-git-state AC-2 an existing block is updated key by key and the other keys of the file keep their bytes"
      - "integrations/specsmd/src/git/state/git-state.test.ts::writeGitBlock > record-git-state AC-2 a write keeps an existing block in place between the other keys"
      - "integrations/specsmd/src/git/state/git-state.test.ts::writeGitBlock > record-git-state AC-2 the write is atomic: no temporary file is left next to the target"
      - "integrations/specsmd/src/git/state/git-state.test.ts::writeGitBlock > record-git-state AC-2 a file with a broken frontmatter is left unchanged and the write fails"
      - "integrations/specsmd/src/git/state/git-state.test.ts::writeGitBlock > record-git-state AC-2 property: any other keys and comments keep their bytes when the git block is written"
  "record-git-state#AC-3":
    tests:
      - "integrations/specsmd/src/git/state/git-events.test.ts::appendGitEvent > record-git-state AC-3 a second event is appended as the next row of the same table"
      - "integrations/specsmd/src/git/state/git-events.test.ts::appendGitEvent > record-git-state AC-3 a row is added directly after the last row of an existing table and the rest of the log stays unchanged"
      - "integrations/specsmd/src/git/state/git-events.test.ts::appendGitEvent > record-git-state AC-3 an event for a log file that does not exist yet creates the file with the table"
      - "integrations/specsmd/src/git/state/git-events.test.ts::appendGitEvent > record-git-state AC-3 the append is atomic: no temporary file is left next to the log"
  "record-git-state#EC-1":
    tests:
      - "integrations/specsmd/src/git/state/git-events.test.ts::appendGitEvent > record-git-state EC-1 a log without the table gets the table with the row and the existing content stays unchanged"
      - "integrations/specsmd/src/git/state/git-events.test.ts::appendGitEvent > record-git-state EC-1 the separator line follows the header line and the row follows the separator"
  "report-git-status#AC-1":
    tests:
      - "integrations/specsmd/src/git/commands/status.test.ts::status > report-git-status AC-1 lists the topic and every bolt with provider, worktree and the state integrated, unmerged or missing"
      - "integrations/specsmd/src/git/commands/status.test.ts::status > report-git-status AC-1 the text output has a line per bolt with its state, provider, branch and worktree"
  "report-git-status#AC-2":
    tests:
      - "integrations/specsmd/src/git/commands/status.test.ts::status > report-git-status AC-2 a recorded worktree path that no longer exists is reported as missing"
  "report-git-status#AC-3":
    tests:
      - "integrations/specsmd/src/git/commands/status.test.ts::status > report-git-status AC-3 an intent without a git block is reported as legacy"
  "report-git-status#AC-4":
    tests:
      - "integrations/specsmd/src/git/commands/status.test.ts::status > report-git-status AC-4 --json prints one object with the intents under result and the same data as the text output"
  "report-git-status#EC-1":
    tests:
      - "integrations/specsmd/src/git/commands/status.test.ts::status > report-git-status EC-1 an unknown --intent exits 3 naming the intent"
      - "integrations/specsmd/src/git/commands/status.test.ts::status > report-git-status EC-1 without --intent every intent of memory-bank/intents in the current tree is listed"
      - "integrations/specsmd/src/git/commands/status.test.ts::status > report-git-status EC-1 an --intent that is not an id exits 2"
  "start-stage-and-bolt-branches#AC-1":
    tests:
      - "integrations/specsmd/src/git/commands/start.test.ts::bolt start > start-stage-and-bolt-branches AC-1 creates the work branch and worktree from the topic tip and records base_commit and the git event"
      - "integrations/specsmd/src/git/commands/start.test.ts::bolt start > start-stage-and-bolt-branches AC-1 the base is the tip of the recorded topic branch, not the head of the current branch"
      - "integrations/specsmd/src/git/commands/start.test.ts::bolt start > start-stage-and-bolt-branches AC-1 with the Orca provider the worktree is created through Orca from the topic branch"
  "start-stage-and-bolt-branches#AC-2":
    tests:
      - "integrations/specsmd/src/git/commands/start.test.ts::bolt start > start-stage-and-bolt-branches AC-2 a required bolt that is not integrated exits 3 naming every missing bolt and creates nothing"
  "start-stage-and-bolt-branches#AC-3":
    tests:
      - "integrations/specsmd/src/git/commands/start.test.ts::bolt start > start-stage-and-bolt-branches AC-3 a bolt with a recorded branch that exists exits 3 with the recorded branch and worktree"
      - "integrations/specsmd/src/git/commands/start.test.ts::bolt start > start-stage-and-bolt-branches AC-3 a bolt without a record whose work branch exists locally exits 3 naming the branch"
      - "integrations/specsmd/src/git/commands/start.test.ts::bolt start > start-stage-and-bolt-branches AC-3 a bolt without a record whose work branch exists as a remote-tracking branch exits 3"
  "start-stage-and-bolt-branches#AC-4":
    tests:
      - "integrations/specsmd/src/git/commands/start.test.ts::stage start > start-stage-and-bolt-branches AC-4 stage start operations creates the branch and worktree from the topic tip and records operations_branch in requirements.md"
      - "integrations/specsmd/src/git/commands/start.test.ts::stage start > start-stage-and-bolt-branches AC-4 a second stage start for operations exits 3 because the branch exists"
      - "integrations/specsmd/src/git/commands/start.test.ts::stage start > start-stage-and-bolt-branches AC-4 an unknown intent exits 3 and creates nothing"
      - "integrations/specsmd/src/git/commands/start.test.ts::stage start > start-stage-and-bolt-branches AC-4 a stage other than inception and operations exits 2"
  "start-stage-and-bolt-branches#EC-1":
    tests:
      - "integrations/specsmd/src/git/commands/start.test.ts::stage start > start-stage-and-bolt-branches EC-1 stage start inception for an intent with a recorded inception branch exits 3 with the recorded branch and worktree"
  "start-stage-and-bolt-branches#EC-2":
    tests:
      - "integrations/specsmd/src/git/commands/start.test.ts::bolt start > start-stage-and-bolt-branches EC-2 an unknown bolt id exits 3 naming the bolt and creates nothing"
      - "integrations/specsmd/src/git/commands/start.test.ts::bolt start > start-stage-and-bolt-branches EC-2 a legacy intent without a git block exits 3 naming the cause and creates nothing"
      - "integrations/specsmd/src/git/commands/start.test.ts::bolt start > start-stage-and-bolt-branches EC-2 a bolt id that is not an id exits 2"
  "start-topic-branch#AC-1":
    tests:
      - "integrations/specsmd/src/git/commands/start.test.ts::topic start > start-topic-branch AC-1 fetches, creates the topic from origin/dev without touching local dev, then the inception branch and both worktrees"
      - "integrations/specsmd/src/git/commands/start.test.ts::topic start > start-topic-branch AC-1 with the Orca provider both worktrees are created through Orca and the branches carry the requested names"
  "start-topic-branch#AC-2":
    tests:
      - "integrations/specsmd/src/git/commands/start.test.ts::topic start > start-topic-branch AC-2 a hotfix topic is created from origin/main"
  "start-topic-branch#AC-3":
    tests:
      - "integrations/specsmd/src/git/commands/start.test.ts::topic start > start-topic-branch AC-3 'an existing local topic branch' exits 3 and creates nothing"
      - "integrations/specsmd/src/git/commands/start.test.ts::topic start > start-topic-branch AC-3 'an existing topic branch on the remote' exits 3 and creates nothing"
      - "integrations/specsmd/src/git/commands/start.test.ts::topic start > start-topic-branch AC-3 'an existing local inception branch' exits 3 and creates nothing"
      - "integrations/specsmd/src/git/commands/start.test.ts::topic start > start-topic-branch AC-3 'an existing topic worktree path' exits 3 and creates nothing"
      - "integrations/specsmd/src/git/commands/start.test.ts::topic start > start-topic-branch AC-3 'an existing inception worktree path' exits 3 and creates nothing"
  "start-topic-branch#AC-4":
    tests:
      - "integrations/specsmd/src/git/commands/start.test.ts::topic start > start-topic-branch AC-4 a failed fetch exits 5 and creates nothing"
  "start-topic-branch#AC-5":
    tests:
      - "integrations/specsmd/src/git/commands/start.test.ts::topic start > start-topic-branch AC-5 the git block of requirements.md and the git events are written in the inception worktree and are not committed"
      - "integrations/specsmd/src/git/commands/start.test.ts::topic start > start-topic-branch AC-5 requirements.md and the inception log are created when the base branch has neither"
  "start-topic-branch#EC-1":
    tests:
      - "integrations/specsmd/src/git/commands/start.test.ts::topic start > start-topic-branch EC-1 an inception branch that cannot be created removes the topic branch and worktree of this run and exits 3 with the cause"
  "start-topic-branch#EC-2":
    tests:
      - "integrations/specsmd/src/git/commands/start.test.ts::topic start > start-topic-branch EC-2 'type release' exits 2 and creates nothing"
      - "integrations/specsmd/src/git/commands/start.test.ts::topic start > start-topic-branch EC-2 'an unknown type' exits 2 and creates nothing"
      - "integrations/specsmd/src/git/commands/start.test.ts::topic start > start-topic-branch EC-2 'a name with upper case' exits 2 and creates nothing"
      - "integrations/specsmd/src/git/commands/start.test.ts::topic start > start-topic-branch EC-2 'a name with a double dash' exits 2 and creates nothing"
      - "integrations/specsmd/src/git/commands/start.test.ts::topic start > start-topic-branch EC-2 'an intent that is not an id' exits 2 and creates nothing"
      - "integrations/specsmd/src/git/commands/start.test.ts::topic start > start-topic-branch EC-2 a missing option exits 2"
  "worktree-provider-orca-git#AC-1":
    tests:
      - "integrations/specsmd/src/git/worktree/orca-client.test.ts::createOrcaClient > worktree-provider-orca-git AC-1 create runs orca worktree create with name, base branch, parent worktree and --json"
      - "integrations/specsmd/src/git/worktree/orca-client.test.ts::createOrcaClient > worktree-provider-orca-git AC-1 create without a parent omits --parent-worktree"
      - "integrations/specsmd/src/git/worktree/orca-client.test.ts::createOrcaClient > worktree-provider-orca-git AC-1 create returns the path, the branch without refs/heads/ and the head"
      - "integrations/specsmd/src/git/worktree/orca-client.test.ts::createOrcaClient > worktree-provider-orca-git AC-1 create rejects with the error output when orca exits non-zero"
      - "integrations/specsmd/src/git/worktree/orca-client.test.ts::createOrcaClient > worktree-provider-orca-git AC-1 create rejects when the output is not the expected JSON"
      - "integrations/specsmd/src/git/worktree/orca-client.test.ts::createOrcaClient > worktree-provider-orca-git AC-1 status runs orca status --json and reports a reachable runtime"
      - "integrations/specsmd/src/git/worktree/orca-provider.test.ts::orca provider create > worktree-provider-orca-git AC-1 create calls orca with the requested name, the base branch and the parent branch"
      - "integrations/specsmd/src/git/worktree/orca-provider.test.ts::orca provider create > worktree-provider-orca-git AC-1 create without a parent passes no parent branch"
      - "integrations/specsmd/src/git/worktree/orca-provider.test.ts::orca provider create > worktree-provider-orca-git AC-1 a failed orca create is passed on to the caller as a rejection"
      - "integrations/specsmd/src/git/worktree/select.test.ts::selectProvider > worktree-provider-orca-git AC-1 worktree_provider orca with a reachable runtime selects the Orca provider without a fallback"
  "worktree-provider-orca-git#AC-2":
    tests:
      - "integrations/specsmd/src/git/worktree/orca-provider.test.ts::orca provider create > worktree-provider-orca-git AC-2 a branch with another name, no own commits and the base as head is renamed to the requested name"
      - "integrations/specsmd/src/git/worktree/orca-provider.test.ts::orca provider create > worktree-provider-orca-git AC-2 the recorded path is the one Orca returned, not a git provider path"
      - "integrations/specsmd/src/git/worktree/orca-provider.test.ts::orca provider create > worktree-provider-orca-git AC-2 the base commit is the commit of the base ref, also for a remote-tracking base"
  "worktree-provider-orca-git#AC-3":
    tests:
      - "integrations/specsmd/src/git/commands/start.test.ts::worktree provider fallback of topic start > worktree-provider-orca-git AC-3 an Orca branch that fails verification exits 3 and does not fall back to git"
      - "integrations/specsmd/src/git/worktree/orca-provider.test.ts::orca provider create > worktree-provider-orca-git AC-3 a branch with own commits is refused with exit 3, nothing renamed or removed"
      - "integrations/specsmd/src/git/worktree/orca-provider.test.ts::orca provider create > worktree-provider-orca-git AC-3 a branch whose head is not the base is refused with exit 3, nothing renamed or removed"
      - "integrations/specsmd/src/git/worktree/orca-provider.test.ts::orca provider create > worktree-provider-orca-git AC-3 an exact-name branch with own commits is refused with exit 3"
  "worktree-provider-orca-git#AC-4":
    tests:
      - "integrations/specsmd/src/git/commands/start.test.ts::worktree provider fallback of topic start > worktree-provider-orca-git AC-4 an unreachable runtime falls back to the git provider and the reason is logged"
      - "integrations/specsmd/src/git/commands/start.test.ts::worktree provider fallback of topic start > worktree-provider-orca-git AC-4 worktree_provider git is logged as the reason for using the git provider"
      - "integrations/specsmd/src/git/commands/start.test.ts::worktree provider fallback of topic start > worktree-provider-orca-git AC-4 an Orca create that fails falls back to the git provider with the reason logged"
      - "integrations/specsmd/src/git/worktree/git-provider.test.ts::git provider create > worktree-provider-orca-git AC-4 create runs git worktree add -b into <root>/<branch with / as ->"
      - "integrations/specsmd/src/git/worktree/git-provider.test.ts::git provider create > worktree-provider-orca-git AC-4 the directory keeps -- of a work branch and replaces only /"
      - "integrations/specsmd/src/git/worktree/git-provider.test.ts::git provider create > worktree-provider-orca-git AC-4 the base commit is the commit of the base ref at creation"
      - "integrations/specsmd/src/git/worktree/git-provider.test.ts::git provider create > worktree-provider-orca-git AC-4 list reports the worktrees of the repository with branch and head"
      - "integrations/specsmd/src/git/worktree/orca-client.test.ts::createOrcaClient > worktree-provider-orca-git AC-4 status reports an unreachable runtime with a reason"
      - "integrations/specsmd/src/git/worktree/orca-client.test.ts::createOrcaClient > worktree-provider-orca-git AC-4 status reports an unreachable runtime when the orca program cannot be started"
      - "integrations/specsmd/src/git/worktree/orca-client.test.ts::createOrcaClient > worktree-provider-orca-git AC-4 status reports an unreachable runtime when orca exits non-zero"
      - "integrations/specsmd/src/git/worktree/select.test.ts::selectProvider > worktree-provider-orca-git AC-4 an unreachable runtime selects the git provider and the fallback reason names the runtime reason"
      - "integrations/specsmd/src/git/worktree/select.test.ts::selectProvider > worktree-provider-orca-git AC-4 a failing status check selects the git provider and the fallback reason carries the error"
      - "integrations/specsmd/src/git/worktree/select.test.ts::selectProvider > worktree-provider-orca-git AC-4 worktree_provider git selects the git provider, names worktree_provider in the reason and does not ask Orca"
      - "integrations/specsmd/src/git/worktree/select.test.ts::selectProvider > worktree-provider-orca-git AC-4 the git provider creates the worktree in the parent directory of the repository when worktree_root is null"
      - "integrations/specsmd/src/git/worktree/select.test.ts::selectProvider > worktree-provider-orca-git AC-4 the git provider creates the worktree in worktree_root when it is set"
  "worktree-provider-orca-git#AC-5":
    tests:
      - "integrations/specsmd/src/git/worktree/git-provider.test.ts::git provider remove > worktree-provider-orca-git AC-5 remove deletes the worktree and the branch after the is-ancestor check"
      - "integrations/specsmd/src/git/worktree/git-provider.test.ts::git provider remove > worktree-provider-orca-git AC-5 remove accepts a branch without own commits (the target contains its head)"
      - "integrations/specsmd/src/git/worktree/git-provider.test.ts::removal through either provider > worktree-provider-orca-git AC-5 property: a branch that is not an ancestor of the target is never removed by either provider"
      - "integrations/specsmd/src/git/worktree/orca-client.test.ts::createOrcaClient > worktree-provider-orca-git AC-5 remove runs orca worktree rm for the worktree path"
      - "integrations/specsmd/src/git/worktree/orca-client.test.ts::createOrcaClient > worktree-provider-orca-git AC-5 remove rejects when orca exits non-zero"
      - "integrations/specsmd/src/git/worktree/orca-client.test.ts::createOrcaClient > worktree-provider-orca-git AC-5 list runs orca worktree list --json and maps path, branch and head"
      - "integrations/specsmd/src/git/worktree/orca-provider.test.ts::orca provider remove and list > worktree-provider-orca-git AC-5 remove goes through orca after the is-ancestor check"
      - "integrations/specsmd/src/git/worktree/orca-provider.test.ts::orca provider remove and list > worktree-provider-orca-git AC-5 remove accepts a branch that the target contains after a merge"
      - "integrations/specsmd/src/git/worktree/orca-provider.test.ts::orca provider remove and list > worktree-provider-orca-git AC-5 list returns the worktrees that orca reports"
      - "integrations/specsmd/src/git/worktree/select.test.ts::providerFor > worktree-provider-orca-git AC-5 a worktree recorded by orca is removed by the Orca provider although the configuration says git"
      - "integrations/specsmd/src/git/worktree/select.test.ts::providerFor > worktree-provider-orca-git AC-5 a worktree recorded by git is removed by the git provider although the configuration says orca"
  "worktree-provider-orca-git#EC-1":
    tests:
      - "integrations/specsmd/src/git/worktree/orca-provider.test.ts::orca provider create > worktree-provider-orca-git EC-1 a branch that already has the requested name is verified and returned without git branch -m"
  "worktree-provider-orca-git#EC-2":
    tests:
      - "integrations/specsmd/src/git/worktree/git-provider.test.ts::git provider create > worktree-provider-orca-git EC-2 a target path that already exists is refused with exit 3 and nothing is created"
  "worktree-provider-orca-git#EC-3":
    tests:
      - "integrations/specsmd/src/git/worktree/git-provider.test.ts::git provider remove > worktree-provider-orca-git EC-3 a branch with own commits that the target does not contain is refused with exit 3 and kept"
      - "integrations/specsmd/src/git/worktree/orca-provider.test.ts::orca provider remove and list > worktree-provider-orca-git EC-3 a branch with own commits that the target does not contain is refused with exit 3 and kept"
properties:
  - { ref: "follow-up-worktrees#AC-3", test: "integrations/specsmd/src/git/ids/check-worktrees-findings.test.ts::id check of a hashed bolt matches only its work branch > follow-up-worktrees AC-3 property: a branch without the shape <topic>--construction--<segment>--<intent> is not reported as the work branch of a hashed bolt" }
  - { ref: "record-git-state#AC-2", test: "integrations/specsmd/src/git/state/git-state.test.ts::writeGitBlock > record-git-state AC-2 property: any other keys and comments keep their bytes when the git block is written" }
  - { ref: "worktree-provider-orca-git#AC-5", test: "integrations/specsmd/src/git/worktree/git-provider.test.ts::removal through either provider > worktree-provider-orca-git AC-5 property: a branch that is not an ancestor of the target is never removed by either provider" }
  - { ref: "follow-up-worktrees#AC-5", test: "integrations/specsmd/src/git/worktree/refs.test.ts::assertRefName > follow-up-worktrees AC-5 property: any string that git check-ref-format --branch refuses is rejected" }
extensions:
  "f-0acd2b19546d":
    tests:
      - "integrations/specsmd/src/git/commands/start-findings.test.ts::stage start records the provider that created the stage worktree > f-0acd2b19546d a stage worktree created through Orca is recorded with provider orca when the topic records git"
      - "integrations/specsmd/src/git/commands/start-findings.test.ts::stage start records the provider that created the stage worktree > f-0acd2b19546d a stage worktree created by the git provider is recorded with provider git when the topic records orca"
      - "integrations/specsmd/src/git/commands/provider-record-findings.test.ts::provider recorded per entry by topic start and stage start > f-0acd2b19546d topic start with the git provider records provider and inception_provider git"
      - "integrations/specsmd/src/git/commands/provider-record-findings.test.ts::provider recorded per entry by topic start and stage start > f-0acd2b19546d topic start through Orca records provider and inception_provider orca"
      - "integrations/specsmd/src/git/commands/provider-record-findings.test.ts::provider recorded per entry by topic start and stage start > f-0acd2b19546d stage start through Orca keeps provider and inception_provider and records operations_provider orca"
    epoch: 3
  "f-27fae6b0f7e0":
    tests:
      - "integrations/specsmd/src/git/commands/start-findings.test.ts::only a definite failure of Orca create falls back to git > f-27fae6b0f7e0 'an ok reply without head' exits 3 and the git provider creates no second worktree"
      - "integrations/specsmd/src/git/commands/start-findings.test.ts::only a definite failure of Orca create falls back to git > f-27fae6b0f7e0 'an ok reply that is not JSON' exits 3 and the git provider creates no second worktree"
      - "integrations/specsmd/src/git/commands/start-findings.test.ts::only a definite failure of Orca create falls back to git > f-27fae6b0f7e0 'an ok reply without a worktree object' exits 3 and the git provider creates no second worktree"
      - "integrations/specsmd/src/git/commands/start-findings.test.ts::only a definite failure of Orca create falls back to git > f-27fae6b0f7e0 'a timeout of the program' exits 3 and the git provider creates no second worktree"
    epoch: 2
  "f-2901ef4e8902":
    tests:
      - "integrations/specsmd/src/git/commands/start-findings.test.ts::requires_bolts of an unexpected shape is refused > f-2901ef4e8902 'a scalar id' exits 3 and creates nothing"
      - "integrations/specsmd/src/git/commands/start-findings.test.ts::requires_bolts of an unexpected shape is refused > f-2901ef4e8902 'a mapping' exits 3 and creates nothing"
      - "integrations/specsmd/src/git/commands/start-findings.test.ts::requires_bolts of an unexpected shape is refused > f-2901ef4e8902 'a list with a number' exits 3 and creates nothing"
      - "integrations/specsmd/src/git/commands/start-findings.test.ts::requires_bolts of an unexpected shape is refused > f-2901ef4e8902 'a list with a nested list' exits 3 and creates nothing"
    epoch: 2
  "f-3b09016aee5d":
    tests:
      - "integrations/specsmd/src/git/commands/start-findings.test.ts::a bolt that is integrated is not started again > f-3b09016aee5d a bolt with a recorded integrated_commit whose branch was deleted exits 3 and creates nothing"
    epoch: 2
  "f-3fe6c9569dce":
    tests:
      - "integrations/specsmd/src/git/commands/start-findings.test.ts::fallback from Orca to git is a warning > f-3fe6c9569dce an unreachable runtime logs the reason at warn level without --log-level"
      - "integrations/specsmd/src/git/commands/start-findings.test.ts::fallback from Orca to git is a warning > f-3fe6c9569dce a failed runtime check logs the reason at warn level without --log-level"
      - "integrations/specsmd/src/git/commands/start-findings.test.ts::fallback from Orca to git is a warning > f-3fe6c9569dce an Orca create that fails logs the reason at warn level without --log-level"
    epoch: 2
  "f-c0f5c3a549bf":
    tests:
      - "integrations/specsmd/src/git/commands/start-findings.test.ts::log path that is a symlink > f-c0f5c3a549bf bolt start refuses with exit 3 when the construction log is a committed symlink and writes nothing outside the worktree"
      - "integrations/specsmd/src/git/state/git-events-findings.test.ts::appendGitEvent with a symlinked log path > f-c0f5c3a549bf a relative link to a file outside the directory is refused with exit 3 and nothing changes"
      - "integrations/specsmd/src/git/state/git-events-findings.test.ts::appendGitEvent with a symlinked log path > f-c0f5c3a549bf an absolute link to a file outside the directory is refused with exit 3 and nothing changes"
      - "integrations/specsmd/src/git/state/git-events-findings.test.ts::appendGitEvent with a symlinked log path > f-c0f5c3a549bf a dangling link is refused with exit 3 and no file is created at its target"
    epoch: 2
  "f-f46a82dc8661":
    tests:
      - "integrations/specsmd/src/git/commands/start-findings.test.ts::bolt.md is read from the topic tip > f-f46a82dc8661 a bolt planned only on the inception branch is refused with exit 3 and no stub bolt.md or branch is created"
      - "integrations/specsmd/src/git/commands/start-findings.test.ts::bolt.md is read from the topic tip > f-f46a82dc8661 requires_bolts of the topic tip decide, not those of the current tree"
      - "integrations/specsmd/src/git/commands/start-findings.test.ts::bolt.md is read from the topic tip > f-f46a82dc8661 the recorded git block of the topic tip decides, not that of the current tree"
    epoch: 2
  "f-4881eb54dfab":
    tests:
      - "integrations/specsmd/src/git/commands/provider-record-findings.test.ts::provider recorded per entry by topic start and stage start > f-4881eb54dfab stage start by the git provider keeps provider and inception_provider orca and records operations_provider git"
      - "integrations/specsmd/src/git/commands/provider-record-findings.test.ts::status reports the provider of each entry > f-4881eb54dfab status reports the topic, inception and operations providers from their own keys"
    epoch: 3
  "f-bd6fd24f2ead":
    tests:
      - "integrations/specsmd/src/git/commands/status-merge-findings.test.ts::status integrated is decided by merge commits > f-bd6fd24f2ead an inception branch that the topic branch only fast-forwarded to is unmerged"
      - "integrations/specsmd/src/git/commands/status-merge-findings.test.ts::status integrated is decided by merge commits > f-bd6fd24f2ead an inception branch rebased onto the topic branch and fast-forwarded is unmerged"
      - "integrations/specsmd/src/git/commands/status-merge-findings.test.ts::status integrated is decided by merge commits > f-bd6fd24f2ead an inception branch merged into the topic branch stays integrated after a fresh-clone style checkout"
    epoch: 3
  "f-c1b2ecf5bf77":
    tests:
      - "integrations/specsmd/src/git/commands/status-merge-findings.test.ts::status integrated is decided by merge commits > f-c1b2ecf5bf77 a topic branch that the remote base only fast-forwarded to is unmerged"
      - "integrations/specsmd/src/git/commands/status-merge-findings.test.ts::status integrated is decided by merge commits > f-c1b2ecf5bf77 a topic branch rebased onto the remote base and fast-forwarded is unmerged"
      - "integrations/specsmd/src/git/commands/status-merge-findings.test.ts::status integrated is decided by merge commits > f-c1b2ecf5bf77 a topic branch merged into the remote base stays integrated after a fresh-clone style checkout"
    epoch: 3
  "f-2ee1a8f3788c":
    tests:
      - "integrations/specsmd/src/git/state/git-state-findings.test.ts::writeGitBlock with a symlinked file > f-2ee1a8f3788c a link named requirements.md to a file outside is refused with exit 3 and the target keeps its bytes"
      - "integrations/specsmd/src/git/state/git-state-findings.test.ts::writeGitBlock with a symlinked file > f-2ee1a8f3788c a link named bolt.md to a file outside is refused with exit 3 and the target keeps its bytes"
      - "integrations/specsmd/src/git/state/git-state-findings.test.ts::writeGitBlock with a symlinked file > f-2ee1a8f3788c an absolute link to a file outside is refused with exit 3 and the target keeps its bytes"
      - "integrations/specsmd/src/git/state/git-state-findings.test.ts::writeGitBlock with a symlinked file > f-2ee1a8f3788c a dangling link is refused with exit 3 and nothing is created at its target"
    epoch: 3
  "f-c4b360cda1e8":
    tests:
      - "integrations/specsmd/src/git/state/git-events-dirlink-findings.test.ts::appendGitEvent with a symlinked directory on the log path > f-c4b360cda1e8 an intent directory that is a link to a directory outside is refused with exit 3 and nothing is written there"
      - "integrations/specsmd/src/git/state/git-events-dirlink-findings.test.ts::appendGitEvent with a symlinked directory on the log path > f-c4b360cda1e8 a unit directory that is a link to a directory outside is refused with exit 3 and nothing is written there"
    epoch: 3
  "f-41d350813a9d":
    tests:
      - "integrations/specsmd/src/git/ids/check-parse-findings.test.ts::id check with an unreadable recorded bolt.md > f-41d350813a9d checkId reports incomplete with a warning that names the unreadable bolt.md"
      - "integrations/specsmd/src/git/ids/check-parse-findings.test.ts::id check with an unreadable recorded bolt.md > f-41d350813a9d aidlc-git id check exits 5 with status incomplete"
    epoch: 3
  "f-46b5c4ed9abb":
    tests:
      - "integrations/specsmd/src/git/commands/start-signal-findings.test.ts::orca create terminated by a signal > f-46b5c4ed9abb topic start exits 3 and the git provider creates no worktree when orca worktree create is killed by a signal"
    epoch: 3
```

## Properties

- `worktree-provider-orca-git#AC-5`: for any branch that is not an ancestor of the target, removal through either provider refuses and leaves the worktree and branch - `integrations/specsmd/src/git/worktree/git-provider.test.ts`; generator: provider git or orca, 1..3 own commits, target unchanged or diverged.
- `record-git-state#AC-2`: for any other keys and inline or full-line comments, writing the git block leaves every other line unchanged - `integrations/specsmd/src/git/state/git-state.test.ts`; generator: 1..8 key or comment lines, with or without an existing block.
- `follow-up-worktrees#AC-5`: for any string that `git check-ref-format --branch` refuses, `assertRefName` rejects - `integrations/specsmd/src/git/worktree/refs.test.ts`; generator: up to 6 fragments of ref-hostile characters, filtered by git itself.
- `follow-up-worktrees#AC-3`: a branch of the shape `<topic>--<inception|operations>--<intent>` is never reported for a hashed bolt, with and without `--intent` - `integrations/specsmd/src/git/ids/check-worktrees-findings.test.ts`; generator: topic type, topic name including the bolt segment, stage, intent slug, hash; one fixed example that reproduces the false match.

## Manual Criteria

none

## Extensions

All tests below fail on an assertion against the current code (round 1 findings).

- `f-0acd2b19546d` (epoch 2): stage start records its own provider - `integrations/specsmd/src/git/commands/start-findings.test.ts::stage start records the provider that created the stage worktree > f-0acd2b19546d a stage worktree created through Orca is recorded with provider orca when the topic records git`
- `f-0acd2b19546d` (epoch 2): stage start records its own provider - `integrations/specsmd/src/git/commands/start-findings.test.ts::stage start records the provider that created the stage worktree > f-0acd2b19546d a stage worktree created by the git provider is recorded with provider git when the topic records orca`
- `f-1e46c1866d1e` (epoch 2): status integrated means merged into the target - `integrations/specsmd/src/git/commands/status-findings.test.ts::status integrated means merged into the integration target > f-1e46c1866d1e a freshly started topic and inception branch without own commits are not integrated`
- `f-1e46c1866d1e` (epoch 2): status integrated means merged into the target - `integrations/specsmd/src/git/commands/status-findings.test.ts::status integrated means merged into the integration target > f-1e46c1866d1e an inception branch with own commits that is merged into the topic branch is integrated while the topic branch is not`
- `f-27fae6b0f7e0` (epoch 2): only a definite Orca create failure falls back - `integrations/specsmd/src/git/commands/start-findings.test.ts::only a definite failure of Orca create falls back to git > f-27fae6b0f7e0 'an ok reply without head' exits 3 and the git provider creates no second worktree`
- `f-27fae6b0f7e0` (epoch 2): only a definite Orca create failure falls back - `integrations/specsmd/src/git/commands/start-findings.test.ts::only a definite failure of Orca create falls back to git > f-27fae6b0f7e0 'an ok reply that is not JSON' exits 3 and the git provider creates no second worktree`
- `f-27fae6b0f7e0` (epoch 2): only a definite Orca create failure falls back - `integrations/specsmd/src/git/commands/start-findings.test.ts::only a definite failure of Orca create falls back to git > f-27fae6b0f7e0 'an ok reply without a worktree object' exits 3 and the git provider creates no second worktree`
- `f-27fae6b0f7e0` (epoch 2): only a definite Orca create failure falls back - `integrations/specsmd/src/git/commands/start-findings.test.ts::only a definite failure of Orca create falls back to git > f-27fae6b0f7e0 'a timeout of the program' exits 3 and the git provider creates no second worktree`
- `f-2901ef4e8902` (epoch 2): malformed requires_bolts is refused - `integrations/specsmd/src/git/commands/start-findings.test.ts::requires_bolts of an unexpected shape is refused > f-2901ef4e8902 'a scalar id' exits 3 and creates nothing`
- `f-2901ef4e8902` (epoch 2): malformed requires_bolts is refused - `integrations/specsmd/src/git/commands/start-findings.test.ts::requires_bolts of an unexpected shape is refused > f-2901ef4e8902 'a mapping' exits 3 and creates nothing`
- `f-2901ef4e8902` (epoch 2): malformed requires_bolts is refused - `integrations/specsmd/src/git/commands/start-findings.test.ts::requires_bolts of an unexpected shape is refused > f-2901ef4e8902 'a list with a number' exits 3 and creates nothing`
- `f-2901ef4e8902` (epoch 2): malformed requires_bolts is refused - `integrations/specsmd/src/git/commands/start-findings.test.ts::requires_bolts of an unexpected shape is refused > f-2901ef4e8902 'a list with a nested list' exits 3 and creates nothing`
- `f-3b09016aee5d` (epoch 2): integrated bolt is not started again - `integrations/specsmd/src/git/commands/start-findings.test.ts::a bolt that is integrated is not started again > f-3b09016aee5d a bolt with a recorded integrated_commit whose branch was deleted exits 3 and creates nothing`
- `f-3fe6c9569dce` (epoch 2): fallback to git logged at warn - `integrations/specsmd/src/git/commands/start-findings.test.ts::fallback from Orca to git is a warning > f-3fe6c9569dce an unreachable runtime logs the reason at warn level without --log-level`
- `f-3fe6c9569dce` (epoch 2): fallback to git logged at warn - `integrations/specsmd/src/git/commands/start-findings.test.ts::fallback from Orca to git is a warning > f-3fe6c9569dce a failed runtime check logs the reason at warn level without --log-level`
- `f-3fe6c9569dce` (epoch 2): fallback to git logged at warn - `integrations/specsmd/src/git/commands/start-findings.test.ts::fallback from Orca to git is a warning > f-3fe6c9569dce an Orca create that fails logs the reason at warn level without --log-level`
- `f-b2472ff5dc8f` (epoch 2): init refuses a detached HEAD with git.base_commit - `integrations/specsmd/src/gate/loop/commands-lifecycle-findings.test.ts::init with git.base_commit and a detached HEAD > f-b2472ff5dc8f a detached HEAD is refused with exit 3 when only git.base_commit is recorded`
- `f-c0f5c3a549bf` (epoch 2): log write must not follow a symlink - `integrations/specsmd/src/git/commands/start-findings.test.ts::log path that is a symlink > f-c0f5c3a549bf bolt start refuses with exit 3 when the construction log is a committed symlink and writes nothing outside the worktree`
- `f-c0f5c3a549bf` (epoch 2): log write must not follow a symlink - `integrations/specsmd/src/git/state/git-events-findings.test.ts::appendGitEvent with a symlinked log path > f-c0f5c3a549bf a relative link to a file outside the directory is refused with exit 3 and nothing changes`
- `f-c0f5c3a549bf` (epoch 2): log write must not follow a symlink - `integrations/specsmd/src/git/state/git-events-findings.test.ts::appendGitEvent with a symlinked log path > f-c0f5c3a549bf an absolute link to a file outside the directory is refused with exit 3 and nothing changes`
- `f-c0f5c3a549bf` (epoch 2): log write must not follow a symlink - `integrations/specsmd/src/git/state/git-events-findings.test.ts::appendGitEvent with a symlinked log path > f-c0f5c3a549bf a dangling link is refused with exit 3 and no file is created at its target`
- `f-f46a82dc8661` (epoch 2): bolt.md read from the topic tip - `integrations/specsmd/src/git/commands/start-findings.test.ts::bolt.md is read from the topic tip > f-f46a82dc8661 a bolt planned only on the inception branch is refused with exit 3 and no stub bolt.md or branch is created`
- `f-f46a82dc8661` (epoch 2): bolt.md read from the topic tip - `integrations/specsmd/src/git/commands/start-findings.test.ts::bolt.md is read from the topic tip > f-f46a82dc8661 requires_bolts of the topic tip decide, not those of the current tree`
- `f-f46a82dc8661` (epoch 2): bolt.md read from the topic tip - `integrations/specsmd/src/git/commands/start-findings.test.ts::bolt.md is read from the topic tip > f-f46a82dc8661 the recorded git block of the topic tip decides, not that of the current tree`
- `f-f48f9f3a0f70` (epoch 2): status integrated means merged into the target (second report) - `integrations/specsmd/src/git/commands/status-findings.test.ts::status integrated means merged into the integration target > f-f48f9f3a0f70 topic, inception and operations branches that start at origin/dev are not integrated`
- `f-f48f9f3a0f70` (epoch 2): status integrated means merged into the target (second report) - `integrations/specsmd/src/git/commands/status-findings.test.ts::status integrated means merged into the integration target > f-f48f9f3a0f70 an operations branch with own commits that is merged into the topic branch is integrated while the topic branch is not`

Round 2 (epoch 3): all tests below fail on an assertion against the current code. The two epoch 2 tests of `f-0acd2b19546d` expect the single `provider` key to be overwritten and are amended through the conflict channel.

Amendments: f-0acd2b19546d test 1 amended, conflict c-328ddef84c2c

Amendments: f-0acd2b19546d test 2 amended, conflict c-99afb0d7c393

- `f-0acd2b19546d` (epoch 3): provider is recorded per entry (topic/inception/operations keys) - `integrations/specsmd/src/git/commands/provider-record-findings.test.ts::provider recorded per entry by topic start and stage start > f-0acd2b19546d topic start with the git provider records provider and inception_provider git`
- `f-0acd2b19546d` (epoch 3): provider is recorded per entry (topic/inception/operations keys) - `integrations/specsmd/src/git/commands/provider-record-findings.test.ts::provider recorded per entry by topic start and stage start > f-0acd2b19546d topic start through Orca records provider and inception_provider orca`
- `f-0acd2b19546d` (epoch 3): provider is recorded per entry (topic/inception/operations keys) - `integrations/specsmd/src/git/commands/provider-record-findings.test.ts::provider recorded per entry by topic start and stage start > f-0acd2b19546d stage start through Orca keeps provider and inception_provider and records operations_provider orca`
- `f-4881eb54dfab` (epoch 3): status and stage start use the provider of each entry - `integrations/specsmd/src/git/commands/provider-record-findings.test.ts::provider recorded per entry by topic start and stage start > f-4881eb54dfab stage start by the git provider keeps provider and inception_provider orca and records operations_provider git`
- `f-4881eb54dfab` (epoch 3): status and stage start use the provider of each entry - `integrations/specsmd/src/git/commands/provider-record-findings.test.ts::status reports the provider of each entry > f-4881eb54dfab status reports the topic, inception and operations providers from their own keys`
- `f-bd6fd24f2ead` (epoch 3): stage integrated by merge-parent detection - `integrations/specsmd/src/git/commands/status-merge-findings.test.ts::status integrated is decided by merge commits > f-bd6fd24f2ead an inception branch that the topic branch only fast-forwarded to is unmerged`
- `f-bd6fd24f2ead` (epoch 3): stage integrated by merge-parent detection - `integrations/specsmd/src/git/commands/status-merge-findings.test.ts::status integrated is decided by merge commits > f-bd6fd24f2ead an inception branch rebased onto the topic branch and fast-forwarded is unmerged`
- `f-bd6fd24f2ead` (epoch 3): stage integrated by merge-parent detection - `integrations/specsmd/src/git/commands/status-merge-findings.test.ts::status integrated is decided by merge commits > f-bd6fd24f2ead an inception branch merged into the topic branch stays integrated after a fresh-clone style checkout`
- `f-c1b2ecf5bf77` (epoch 3): topic integrated by merge-parent detection - `integrations/specsmd/src/git/commands/status-merge-findings.test.ts::status integrated is decided by merge commits > f-c1b2ecf5bf77 a topic branch that the remote base only fast-forwarded to is unmerged`
- `f-c1b2ecf5bf77` (epoch 3): topic integrated by merge-parent detection - `integrations/specsmd/src/git/commands/status-merge-findings.test.ts::status integrated is decided by merge commits > f-c1b2ecf5bf77 a topic branch rebased onto the remote base and fast-forwarded is unmerged`
- `f-c1b2ecf5bf77` (epoch 3): topic integrated by merge-parent detection - `integrations/specsmd/src/git/commands/status-merge-findings.test.ts::status integrated is decided by merge commits > f-c1b2ecf5bf77 a topic branch merged into the remote base stays integrated after a fresh-clone style checkout`
- `f-2ee1a8f3788c` (epoch 3): git block write must not follow a symlinked file - `integrations/specsmd/src/git/state/git-state-findings.test.ts::writeGitBlock with a symlinked file > f-2ee1a8f3788c a link named requirements.md to a file outside is refused with exit 3 and the target keeps its bytes`
- `f-2ee1a8f3788c` (epoch 3): git block write must not follow a symlinked file - `integrations/specsmd/src/git/state/git-state-findings.test.ts::writeGitBlock with a symlinked file > f-2ee1a8f3788c a link named bolt.md to a file outside is refused with exit 3 and the target keeps its bytes`
- `f-2ee1a8f3788c` (epoch 3): git block write must not follow a symlinked file - `integrations/specsmd/src/git/state/git-state-findings.test.ts::writeGitBlock with a symlinked file > f-2ee1a8f3788c an absolute link to a file outside is refused with exit 3 and the target keeps its bytes`
- `f-2ee1a8f3788c` (epoch 3): git block write must not follow a symlinked file - `integrations/specsmd/src/git/state/git-state-findings.test.ts::writeGitBlock with a symlinked file > f-2ee1a8f3788c a dangling link is refused with exit 3 and nothing is created at its target`
- `f-c4b360cda1e8` (epoch 3): log write must not follow a symlinked directory - `integrations/specsmd/src/git/state/git-events-dirlink-findings.test.ts::appendGitEvent with a symlinked directory on the log path > f-c4b360cda1e8 an intent directory that is a link to a directory outside is refused with exit 3 and nothing is written there`
- `f-c4b360cda1e8` (epoch 3): log write must not follow a symlinked directory - `integrations/specsmd/src/git/state/git-events-dirlink-findings.test.ts::appendGitEvent with a symlinked directory on the log path > f-c4b360cda1e8 a unit directory that is a link to a directory outside is refused with exit 3 and nothing is written there`
- `f-41d350813a9d` (epoch 3): unreadable recorded bolt.md makes the id check incomplete - `integrations/specsmd/src/git/ids/check-parse-findings.test.ts::id check with an unreadable recorded bolt.md > f-41d350813a9d checkId reports incomplete with a warning that names the unreadable bolt.md`
- `f-41d350813a9d` (epoch 3): unreadable recorded bolt.md makes the id check incomplete - `integrations/specsmd/src/git/ids/check-parse-findings.test.ts::id check with an unreadable recorded bolt.md > f-41d350813a9d aidlc-git id check exits 5 with status incomplete`
- `f-46b5c4ed9abb` (epoch 3): signal-terminated orca create is an unknown outcome - `integrations/specsmd/src/git/commands/start-signal-findings.test.ts::orca create terminated by a signal > f-46b5c4ed9abb topic start exits 3 and the git provider creates no worktree when orca worktree create is killed by a signal`

## Procedural Notes

- `stub_files` was `[]` in the configuration snapshot of `verification/state.json` (the list of `vc-01-plan.md` did not reach the snapshot at `init`), so the write hook denied production stubs in phase `test-authoring`. The orchestrator copied the stub files prepared by the test author into `integrations/specsmd/src/git/` before the red gate; they only throw `NotImplementedError`. Approved procedurally by Egor Morozov at CP-B.
- Residual risk for CP-C: the argv and the JSON shape of `orca worktree create --json` are assumed in unit tests with a fake `exec`; no test calls the real `orca` binary.

Note: the repro tests of f-1e46c1866d1e, f-f48f9f3a0f70 and f-b2472ff5dc8f are unlinked regression tests: the findings were recorded as accepted decisions (reading b, fixed in this round), so the red gate does not accept them as extensions of OPEN findings.
