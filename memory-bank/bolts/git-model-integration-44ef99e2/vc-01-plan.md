---
stage: plan
bolt: git-model-integration-44ef99e2
created: 2026-10-19T22:40:00Z
---

# Plan - git-model

## Objective

Deliver the integration half of the new git model in `aidlc-git`: `integrate` writes exactly one `--no-ff` merge commit
with the trailers `Bolt: <bolt-id>` / `Intent: <intent-id>` and no record commit; the integrated state of a bolt is
derived from git (a reachable commit with an exact `Bolt` trailer, or the historical subject
`merge(<intent-id>): integrate bolt <bolt-id>`) in `bolt start`, `status` and `intent finish`, and no code parses ids
out of branch names; the new `aidlc-git sync` merges the target into the topic branch only while no verify loop of the
intent is active; integration conflicts are resolved on the topic branch and finished with `integrate --continue`.
Stories: single-merge-integration, integration-state-from-git, upstream-sync-policy, integration-conflict-on-topic.
Deferred findings of `git-model-branches-44ef99e2` handled here: f-0336f767e732, f-dd5044302d9f, f-a57d6bff14e3 and the
residual "session bolts never count as integrated" (CP3 decision 7).

## Criteria

Criteria are copied verbatim from the stories; edge cases are `<story>#EC-<n>` in table order.

### single-merge-integration

- `single-merge-integration#AC-1`: **Given** a complete isolated bolt on `bolt/<bolt-id>` with changes against the topic and clean bolt and topic worktrees, **When** `aidlc-git integrate --intent <intent-id> --bolt <bolt-id>` runs in the topic worktree, **Then** it exits 0, `git rev-list --first-parent --count <pre>..HEAD` on the topic branch is 1, `HEAD` has two parents and its second parent is the former tip of `bolt/<bolt-id>`
- `single-merge-integration#AC-2`: **Given** that merge commit, **When** `git log -1 --format=%s` and `git interpret-trailers --parse` read it, **Then** the subject is `merge(<intent-id>): integrate bolt <bolt-id>` and the trailers are exactly `Bolt: <bolt-id>` and `Intent: <intent-id>`
- `single-merge-integration#AC-3`: **Given** a successful integration, **When** the topic worktree is inspected, **Then** `git status --porcelain` is empty, `bolt.md` at the topic tip has no `integrated_commit` key, and no `bolt-integrated` row was appended to any log
- `single-merge-integration#AC-4`: **Given** a successful integration, **When** the result is read, **Then** the bolt worktree is removed through its provider, `refs/heads/bolt/<bolt-id>` is deleted, the result has `merge_commit` and `removed: true`, and it has no `record_commit` or `integrated_commit` field
- `single-merge-integration#AC-5`: **Given** a removal that fails after the merge, **When** `integrate` is run again, **Then** it finds the merge commit with trailer `Bolt: <bolt-id>` reachable from the topic, adds no commit, finishes the removal and exits 0
- `single-merge-integration#AC-6`: **Given** a dirty topic or bolt worktree, or a bolt branch without changes against the topic, **When** `integrate` runs, **Then** it exits 3 and the topic `HEAD` is unchanged
- `single-merge-integration#AC-7`: **Given** the bolt's `memory-bank/bolts/<bolt-id>/verification/state.json` with a `phase` other than `complete` or `aborted`, or a session bolt of the same intent on the topic branch in such a phase, **When** `integrate` runs, **Then** it exits 3 naming the bolt and its phase, and nothing is merged
- `single-merge-integration#AC-8`: **Given** a session bolt (`git.branch` equal to `topic_branch`) with `status: complete`, **When** `integrate` runs, **Then** it exits 0, the topic `HEAD` is unchanged, and the result has `mode: session` and `merge_commit: null`; **Given** such a bolt with another `status`, **Then** it exits 3 "bolt is not complete"
- `single-merge-integration#EC-1`: Bolt branch already an ancestor of the topic without a trailer merge -> Exit 3: no integration merge found; branch and worktree kept
- `single-merge-integration#EC-2`: Bolt with no `verification/state.json` (simple bolt type) -> Gate check skipped; integration proceeds
- `single-merge-integration#EC-3`: `integrate` run from the bolt worktree -> Exit 3 (as today, `integrate.ts:456-460`)
- `single-merge-integration#EC-4`: Bolt of another intent passed with `--intent` -> Exit 3 naming the owning intent
- `single-merge-integration#EC-5`: Two integrations in a row of independent bolts -> Two merge commits, one per bolt, no other commits

### integration-state-from-git

- `integration-state-from-git#AC-1`: **Given** a bolt `B` with `requires_bolts: [A]` and a commit reachable from `refs/heads/<topic_branch>` whose trailer `Bolt` equals `A`, **When** `aidlc-git bolt start B` runs, **Then** the dependency check passes; **Given** no such commit, **When** it runs, **Then** it exits 3 naming `A` as not integrated into the topic branch
- `integration-state-from-git#AC-2`: **Given** `bolt.md` of `A` at the topic tip with a leftover `git.integrated_commit` that is reachable from the topic, and no commit with trailer `Bolt: A`, **When** the dependency check, `status` or `intent finish` evaluates `A`, **Then** `A` is not integrated (the field is ignored)
- `integration-state-from-git#AC-3`: **Given** commits whose trailer values are `A-x`, ` A ` inside a body line that is not a trailer, or a trailer `Bolt: A` on a commit that is not reachable from the topic, **When** the integration of `A` is looked up, **Then** none of them counts
- `integration-state-from-git#AC-4`: **Given** a commit with subject `merge(<intent-id>): integrate bolt A` reachable from the topic, where `<intent-id>` is the `intent` of `A`'s `bolt.md` (merges made before the trailer existed), **When** the integration of `A` is looked up, **Then** it counts as the integration commit of `A`
- `integration-state-from-git#AC-5`: **Given** an intent with: an isolated bolt merged with a trailer, an isolated bolt with `bolt/<id>` present and no trailer merge, an isolated bolt merged whose branch received commits after the merge, a completed session bolt whose completion commit carries the trailer, and a bolt whose recorded branch is absent and not merged, **When** `aidlc-git status --intent <intent-id>` runs, **Then** their states are `integrated`, `unmerged`, `unmerged`, `integrated` and `missing`, each `integrated` entry reports `merge_commit` as the commit found, and the result has no `integrated_commit` field
- `integration-state-from-git#AC-6`: **Given** an intent with every bolt `complete` and integrated by trailer, **When** `aidlc-git intent finish <intent-id> --no-fetch` runs in the topic worktree, **Then** the bolt checks pass; **Given** one complete bolt without a reachable integration commit, **Then** it exits 3 with a failure of check `integration` naming that bolt
- `integration-state-from-git#AC-7`: **Given** branches `bolt/<id-of-another-intent>` and an old-form work branch that names this intent but is not recorded in any `bolt.md` of the intent, **When** `intent finish` checks unmerged branches, **Then** only branches recorded in `git.branch` of the intent's `bolt.md` files are checked, and neither branch is reported
- `integration-state-from-git#AC-8`: **Given** the TypeScript sources, **When** `npm run typecheck` runs, **Then** it passes and `BranchClassification` (`src/git/rules/branch-names.ts`) has no `intent`, `stage`, `segment` or `topic` property, so no caller can read an id from a branch name
- `integration-state-from-git#EC-1`: Two commits carry `Bolt: A` (re-integration after a revert) -> The newest reachable one is reported
- `integration-state-from-git#EC-2`: Revert of an integration merge -> Still `integrated` (ancestry only); documented limitation
- `integration-state-from-git#EC-3`: Topic branch absent locally (finished intent) -> Lookup uses `HEAD`
- `integration-state-from-git#EC-4`: Bolt id with a legacy form (no hash) -> Exact trailer match, no hash handling
- `integration-state-from-git#EC-5`: History walk fails (corrupt repository) -> `status` reports `unknown` with the reason; `bolt start` and `intent finish` exit 3

### upstream-sync-policy

- `upstream-sync-policy#AC-1`: **Given** the topic worktree clean, no bolt of the intent with a started verify loop, and `<remote>/<target_branch>` holding commits that the topic lacks, **When** `aidlc-git sync --intent <intent-id>` runs in the topic worktree, **Then** it fetches the remote, adds one `--no-ff` merge commit with subject `merge(<intent-id>): merge <target_branch> into <topic_branch>` whose second parent is `<remote>/<target_branch>`, and exits 0
- `upstream-sync-policy#AC-2`: **Given** a topic branch that already contains `<remote>/<target_branch>`, **When** `sync` runs, **Then** it exits 0 with "up to date" and adds no commit
- `upstream-sync-policy#AC-3`: **Given** a bolt of the intent whose `memory-bank/bolts/<bolt-id>/verification/state.json` has a `phase` other than `complete` or `aborted`, read from the topic worktree or from the recorded worktree of the bolt, **When** `sync` runs, **Then** it exits 3, the message names each such bolt with its phase and says that a verify loop needs a stable `base_commit` and test lock, and the topic `HEAD` is unchanged
- `upstream-sync-policy#AC-4`: **Given** an isolated bolt of the intent whose `bolt/<bolt-id>` is not integrated and whose verify loop has started (`state.json` exists), **When** `sync` runs, **Then** it exits 3 naming the bolt, and nothing is merged
- `upstream-sync-policy#AC-5`: **Given** a merge conflict between the topic and the target, **When** `sync` runs, **Then** the merge is aborted, `git status --porcelain` of the topic worktree is empty, `HEAD` equals the pre-merge commit, the conflicting files are listed, and the exit code is 6
- `upstream-sync-policy#AC-6`: **Given** a dirty topic worktree, a current branch other than `topic_branch`, or a fetch failure, **When** `sync` runs, **Then** it exits 3, 3 and 5 respectively and nothing is merged; with `--no-fetch` the existing `refs/remotes/<remote>/<target_branch>` is used without a fetch
- `upstream-sync-policy#AC-7`: **Given** a successful `sync`, **When** every `bolt/<bolt-id>` branch of the intent is compared with its value before the call, **Then** none changed
- `upstream-sync-policy#AC-8`: **Given** the Bash guard and a worktree on a branch classified `bolt`, **When** a hook input runs `git merge <any-ref>` or `git pull`, **Then** it is denied with a message that bolt branches receive no merges and conflicts are resolved on the topic branch after the bolt is complete
- `upstream-sync-policy#AC-9`: **Given** a bolt whose verify loop is `complete` but whose isolated branch is not yet integrated, **When** `aidlc-git sync --intent <id>` runs, **Then** sync is allowed; only a bolt with an active verify loop (phase not `complete` or `aborted`) refuses sync (CP3 decision 10; supersedes any criterion of this story that refuses sync for a complete but unintegrated bolt)
- `upstream-sync-policy#EC-1`: A bolt loop `aborted` and its branch not integrated -> Refused only if the bolt branch is unintegrated with a started loop (criterion 4)
- `upstream-sync-policy#EC-2`: `state.json` unreadable or invalid JSON -> Exit 3 naming the file (fail closed)
- `upstream-sync-policy#EC-3`: Recorded bolt worktree removed but branch present -> `state.json` read from the branch tip (`git show bolt/<id>:<path>`)
- `upstream-sync-policy#EC-4`: Session bolt complete, isolated bolts all integrated -> `sync` proceeds
- `upstream-sync-policy#EC-5`: Target branch is a local-only branch -> `--no-fetch` merges `refs/heads/<target>`; without it, exit 3 naming the missing remote branch

### integration-conflict-on-topic

- `integration-conflict-on-topic#AC-1`: **Given** a complete isolated bolt whose merge into the topic conflicts, **When** `aidlc-git integrate --intent <intent-id> --bolt <bolt-id>` runs, **Then** it exits 6, `git status --porcelain` of the topic worktree is empty, `HEAD` equals the pre-merge commit, and `bolt/<bolt-id>` and its worktree are kept
- `integration-conflict-on-topic#AC-2`: **Given** that conflict, **When** the output is read, **Then** it lists the conflicting files and the procedure: in the topic worktree run `git merge --no-ff --no-commit bolt/<bolt-id>`, resolve, `git add` the files, then run `aidlc-git integrate --intent <intent-id> --bolt <bolt-id> --continue`; it contains no instruction to merge the topic into the bolt branch
- `integration-conflict-on-topic#AC-3`: **Given** a merge in progress in the topic worktree with `MERGE_HEAD` equal to the tip of `bolt/<bolt-id>` and no unmerged paths, **When** `integrate --continue` runs, **Then** it commits the merge with subject `merge(<intent-id>): integrate bolt <bolt-id>` and the trailers `Bolt: <bolt-id>` and `Intent: <intent-id>`, the topic gains exactly one first-parent commit, the bolt worktree and branch are removed, and it exits 0
- `integration-conflict-on-topic#AC-4`: **Given** `integrate --continue` with no merge in progress, with `MERGE_HEAD` different from the tip of `bolt/<bolt-id>`, or with unmerged paths, **When** it runs, **Then** it exits 3 naming the reason (and the unmerged paths), and nothing is committed or removed
- `integration-conflict-on-topic#AC-5`: **Given** a bolt whose gate `phase` is not `complete` or `aborted`, **When** `integrate` or `integrate --continue` runs, **Then** it exits 3 saying that conflicts are resolved after the bolt is complete, and the merge in progress, if any, is left untouched
- `integration-conflict-on-topic#AC-6`: **Given** the resolution added files outside the bolt's changes, **When** `integrate --continue` commits, **Then** the message body lists the paths of the merge result against the first parent and passes the commit rules of `memory-bank/git.yaml`
- `integration-conflict-on-topic#EC-1`: Developer committed the manual merge with plain `git commit` (no trailer) -> Re-run of `integrate` exits 3: branch is an ancestor but no trailer merge exists; message tells to reset the merge commit and use `--continue`
- `integration-conflict-on-topic#EC-2`: Resolution needs code changes that break tests -> Out of the tool's scope; the developer verifies on the topic branch before `--continue`
- `integration-conflict-on-topic#EC-3`: `--continue` for a session bolt -> Exit 2: session bolts have no merge
- `integration-conflict-on-topic#EC-4`: Topic worktree has unrelated uncommitted changes besides the merge -> Exit 3 listing them; nothing committed

### Deferred findings of git-model-branches-44ef99e2

- `f-0336f767e732`: Integration of an isolated `bolt/<bolt-id>` branch is untested -> covered by the integrate tests of
  `single-merge-integration` on a bolt started with `bolt start --isolated`, once with the bolt record present in the
  topic tree and once with the record only in the bolt worktree.
- `f-dd5044302d9f`: `intent finish` does not report unmerged `bolt/<bolt-id>` branches -> covered by
  `integration-state-from-git#AC-7` (only recorded branches are checked, and a recorded unmerged `bolt/<bolt-id>` is a
  failure of check `branch`).
- `f-a57d6bff14e3`: the fail-closed refusal of `bolt start` on a `bolt.md` of the intent that cannot be parsed
  (`start.ts` `assertNoActiveSession`) is untested -> one regression test; the behaviour already exists, so the test is
  outside the red set (it would pass at red) and is locked with the other tests.
- Residual (CP3 decision 7): a completed session bolt counts as integrated when its `complete` commit with the trailers
  `Bolt:`/`Intent:` is reachable from the topic branch -> `integration-state-from-git#AC-5` (session entry) and the
  dependency check of `bolt start` (`#AC-1`).

## Scope

Profile: `ts`

- `production_globs`: profile default `integrations/specsmd/src/**/*.ts`. Files expected to change:
  - owned: `src/git/commands/integrate.ts`, `src/git/commands/integrate-resolve.ts`, `src/git/commands/status.ts`,
    `src/git/commands/status-sources.ts`, `src/git/commands/finish.ts`, `src/git/commands/sync.ts` (new),
    `src/git/commands/pr.ts` (only if the shared target resolution moves), `src/git/finish/checks.ts`,
    `src/git/commands/start.ts` (dependency check, already-integrated refusal), `src/git/cli.ts` (register `sync`),
    `src/git/state/integration.ts` (new: shared lookup `integrationOf`), `src/git/state/verify-loop.ts` (new: active
    verify loops of an intent from `verification/state.json`), `src/git/state/git-state.ts` / `git-events.ts` only if
    a helper is needed
  - requested extension (CP-A): `src/git/rules/branch-names.ts` (`BranchClassification` reduced to `kind` and
    `problems`, `integration-state-from-git#AC-8`), `src/git/ids/check.ts` (matcher compares built names instead of
    parsed parts), `src/git/messages/templates.ts` (trailers of the integration message, record message removed, sync
    and `--continue` messages), `src/hook/git-rules.ts` (merge/pull denial on a `bolt` branch,
    `upstream-sync-policy#AC-8`), `src/git/commands/commit-files.ts` and `src/git/commands/topic-file.ts` (shared
    record and target helpers, only if needed)
  - not changed: `src/gate/**` (read-only import of the phase constants of `src/gate/loop/types.ts` and the state path
    of `src/gate/loop/paths.ts`), `src/hook/bash-rules.ts`, `src/autonomy/**`, `src/run/**`, `src/models/delegate/**`,
    `src/git/worktree/orca-client.ts`, `.specsmd/**` (CP3 decision 11: `bolt-complete.cjs` is changed by
    `methodology-docs-skills`), `src/metrics/**` (reads record commits of historical intents; unchanged)
- `test_globs`: profile defaults. New tests in owned test paths; existing tests that assert the removed behaviour
  (record commit, `integrated_commit` and `bolt-integrated` rows written by `integrate`, `record_commit` /
  `integrated_commit` result fields, branch classification parts, name-parsed bolts in `status` and `intent finish`)
  are updated or removed by the test author in phase `test-authoring`, never by the implementer. Requested test
  ownership extension: `integrations/specsmd/src/git/**/*.test.ts`, `integrations/specsmd/src/git/test-helpers.ts`,
  `integrations/specsmd/src/hook/git-*.test.ts`, `integrations/specsmd/test/**` (vendored wiring tests that read
  `aidlc-git integrate --help`).
- `stub_files`: `integrations/specsmd/src/git/state/integration.ts` (exports `integrationOf` raising
  `NotImplementedError`), `integrations/specsmd/src/git/state/verify-loop.ts` (exports `activeVerifyLoops` raising
  `NotImplementedError`). Command behaviour (`sync`, `integrate --continue`, `status`, `intent finish`, `bolt start`) is
  driven through `runGitCli` (`src/git/test-helpers.ts`), so a missing command or option fails as an assertion.
- Public interfaces touched:
  - `aidlc-git integrate --intent <id> --bolt <id> [--continue]`: one merge commit with trailers, no record commit;
    result `{mode: local-merge|session|pr, merge_commit, removed, paths}` without `record_commit` / `integrated_commit`;
    exit 6 with the resolution procedure on conflict; `--continue` (new) commits a resolved merge in progress
  - `aidlc-git sync --intent <id> [--no-fetch]` (new)
  - `aidlc-git status`: bolt states derived from git; entries report `merge_commit`; no `integrated_commit` field
  - `aidlc-git intent finish`: integration check from git; branch check limited to branches recorded in the intent's
    `bolt.md` files
  - `aidlc-git bolt start`: dependency check and already-integrated refusal from git
  - `BranchClassification` (`src/git/rules/branch-names.ts`): only `kind` and `problems`
  - Bash guard: `git merge <ref>` / `git pull` denied on a `bolt` branch
  - integration merge message: subject unchanged, trailer paragraph `Bolt: <bolt-id>` / `Intent: <intent-id>`

## Planned Traceability

Test files (all under `integrations/specsmd/src/`); the test author may split or rename them within the test globs.

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `single-merge-integration#AC-1..AC-6`, `#AC-8`, `#EC-1..EC-5` | `git/commands/integrate-single-merge.test.ts` | temporary repos with remote; bolts started with `bolt start --isolated` (git provider) or session bolts; f-0336f767e732: record in the topic tree and record only in the bolt worktree; AC-5 via a failing fake provider removal (Orca fake client) then a rerun |
| `single-merge-integration#AC-7` | `git/commands/integrate-single-merge.test.ts` :: gate phase refusal | `verification/state.json` written by the test in the bolt worktree, in the topic worktree, and for a session bolt of the same intent |
| `integration-state-from-git#AC-1`, `#AC-2` (bolt start part) | `git/commands/start-dependency-git.test.ts` | |
| `integration-state-from-git#AC-3`, `#AC-4`, `#EC-1`, `#EC-3`, `#EC-4`, `#EC-5` | `git/state/integration.test.ts` | unit tests of `integrationOf` on crafted commits (`git commit-tree` / `git commit -F`); EC-5 with an unreadable ref; EC-2 (revert) is a documented limitation and gets one test asserting `integrated` |
| `integration-state-from-git#EC-2` | `git/state/integration.test.ts` :: revert keeps integrated | |
| `integration-state-from-git#AC-2` (status, finish parts), `#AC-5`, `#EC-5` (status) | `git/commands/status-git-state.test.ts` | five-bolt fixture of AC-5; `unknown` with reason on a failing walk |
| `integration-state-from-git#AC-6`, `#AC-7`, `#AC-2` (finish part) | `git/commands/finish-git-state.test.ts` | f-dd5044302d9f: recorded unmerged `bolt/<id>` reported; unrecorded `bolt/<other-intent>` and old-form branch not reported |
| `integration-state-from-git#AC-8` | `git/rules/branch-names-classification.test.ts` | runtime check that classifications carry only `kind`/`problems` for topic, work, bolt, release, hotfix names; the `typecheck` step of the green gate checks the type |
| `upstream-sync-policy#AC-1..AC-7`, `#AC-9`, `#EC-1..EC-5` | `git/commands/sync.test.ts` | remote fixture with diverging target; `state.json` in topic tree, in the recorded bolt worktree and only at the tip of `bolt/<id>` (EC-3) |
| `upstream-sync-policy#AC-8` | `hook/git-rules-bolt-merge.test.ts` | hook entry with a worktree on `bolt/<id>`; `git merge <ref>`, `git pull` denied; same commands allowed on a topic branch |
| `integration-conflict-on-topic#AC-1..AC-6`, `#EC-1..EC-4` | `git/commands/integrate-continue.test.ts` | conflicting topic and bolt edits; EC-1 manual merge committed with plain `git commit` |
| `f-a57d6bff14e3` | `git/commands/start-session-unparsable-record.test.ts` | regression test outside the red set (behaviour present) |

No criterion is `manual`.

## Interpretations (to confirm at CP-A)

1. `upstream-sync-policy#AC-4` and `#EC-1` are read through `#AC-9` (CP3 decision 10, which supersedes them): `sync` is
   refused only by a bolt whose verify loop is active (`phase` other than `complete` or `aborted`), wherever its
   `state.json` is found (topic tree, recorded bolt worktree, tip of the recorded branch); a complete or aborted loop of
   an unintegrated bolt does not refuse. AC-4 is tested with an unintegrated isolated bolt whose active `state.json`
   exists only in its worktree or branch.
2. The lookup `integrationOf` returns the newest reachable commit (topological order) whose `Bolt` trailer equals the
   bolt id exactly, or whose subject equals `merge(<intent of the bolt>): integrate bolt <bolt-id>`, and whether it is a
   merge commit. `bolt start`, `status` and `intent finish` accept any such commit (a session bolt's `complete` commit
   included); the rerun path of `integrate` for an isolated bolt accepts only a merge commit, so a fast-forward or a
   plain `git commit` of a manual merge (whose reachable `complete` commit carries the trailer) is not an integration
   (`single-merge-integration#EC-1`, `integration-conflict-on-topic#EC-1`).
3. In `status`, an isolated bolt with an integration commit is `integrated` only when its branch is absent or its tip is
   contained in the topic branch; a branch with commits after the merge is `unmerged` (`#AC-5`).
4. Old-form work branches stay integrable (CP3 decision 12): a recorded branch is accepted when it equals
   `bolt/<bolt-id>` or the name built by `buildBranchName` from topic, intent and bolt id; nothing is parsed.
5. `BranchClassification` keeps only `kind` and `problems` (the `bolt` property goes too, rule R1); callers that need
   an id build the name from the id and compare.
6. Bash guard: on a `bolt` branch every `git pull` and every `git merge` with a non-option operand is denied;
   `git merge --abort|--quit|--continue` stays allowed.
7. `integrate --continue`: staged changes are the merge result; unstaged changes or untracked files are "unrelated
   uncommitted changes" (`integration-conflict-on-topic#EC-4`, exit 3 listing them).
8. Gate state: `phase` is read as a string from `memory-bank/bolts/<bolt-id>/verification/state.json`; a missing file
   means no loop (simple bolt types), an unreadable file, invalid JSON or an unknown phase refuses with exit 3 naming the
   file (fail closed), in `integrate` and in `sync`.
9. The `sync` merge message: subject of `#AC-1`, body `Merge <remote>/<target> into <topic>.` and the change list,
   validated by the commit rules; no trailers.

## Properties

- `integration-state-from-git#AC-3`: For any bolt id `A` and any commit `c`, `integrationOf(A)` SHALL return `c` only
  when `c` is reachable from the reference ref and the `Bolt` trailer of `c` equals `A` exactly or the subject of `c`
  equals `merge(<intent of A>): integrate bolt A`.
- `single-merge-integration#AC-6` / `#AC-7`, `upstream-sync-policy#AC-3..AC-6`, `integration-conflict-on-topic#AC-4`:
  For any refused `integrate`, `integrate --continue` or `sync` (exit other than 0), the topic `HEAD`, every
  `bolt/<bolt-id>` ref and the `git status --porcelain` output of the topic worktree SHALL be unchanged (except an
  in-progress merge left untouched by `--continue`).
- `single-merge-integration#AC-1` / `integration-conflict-on-topic#AC-3`: For any successful integration of an isolated
  bolt, the first-parent count of the topic branch SHALL grow by exactly 1.

## Security Surface

- Entry points: CLI arguments (`--intent`, `--bolt`, `--continue`, `--no-fetch`), frontmatter of `bolt.md` and
  `requirements.md` (recorded branch, worktree, provider, intent, status), `verification/state.json` of every bolt of
  the intent (topic tree, recorded worktree, branch tip), commit messages and trailers of the topic history, `MERGE_HEAD`
  and the index of the topic worktree, hook input commands on a `bolt` branch.
- Trust boundaries: recorded paths and branch names from repository files become git arguments (`merge`, `branch -D`,
  `show <branch>:<path>`, worktree removal by the provider); commit messages written by anyone are parsed for trailers
  (exact match, no partial or body-line match); JSON state files may be crafted.
- Sinks: `git merge`, `git commit`, `git merge --abort`, `git reset` (rollback), `git branch -D`, worktree directory
  removal through the provider, `git fetch`, the private message file, hook allow/deny decisions.
- Controls in place: `assertIdentifier`, `assertRefName`, refs passed as `refs/heads/<name>`, `withPrivateFiles`,
  ancestry check before branch deletion, recorded worktree checked against `git worktree list`, symlink refusal in
  `writeGitBlock`.

## Loop Budget

- `max_rounds: 3`, `max_extra_rounds: 1` (project defaults kept). Justification: 31 acceptance criteria and 19 edge
  cases across four stories with a public CLI interface and destructive sinks (branch deletion, worktree removal)
  argue for more, but every criterion is precise and automatically testable, the previous bolt of the unit finished in
  two rounds with the same budget, and at `autonomous` the coordinator can raise it with `aidlc-gate budget` (CP3
  decision 3).

## Loop Overrides

none

## Constraints and Compatibility (CP3 decisions 11 and 12, task brief)

- The coordinator integrates the other running bolts with the topic build of `aidlc-git` while this bolt runs; after
  this bolt is integrated, the remaining old-form bolts (`<topic>--construction--<segment>--<intent>`, blocks with
  `integrated_commit`) must still integrate: the recorded old-form branch is accepted by built-name comparison and is
  merged with one trailer merge.
- Historical integrations (CP3 decision 8) are recognised by the subject `merge(<intent-id>): integrate bolt <bolt-id>`
  only; no field is written. This covers `git-model-branches-44ef99e2` (merge `b339174`), which `git-model-migration`
  requires.
- A leftover `integrated_commit` is ignored everywhere (`integration-state-from-git#AC-2`); migrating stored values is
  `git-model-migration`.
- `bolt-complete.cjs` keeps calling `integrate` (CP3 decision 11); it does not read `record_commit`, so removing the
  field does not break it.
- The topic branch is never merged into this bolt branch.

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist. Binding: CP3 decisions 7, 8, 10, 11, 12; rule R1 of
`git-workflow-87d7fac1` (branch names are built from ids, never parsed into ids).

## CP-A Decisions (2026-10-19T22:26:32Z, approved by Egor Morozov through the coordinator, level autonomous)

1. Plan, loop budget (`max_rounds: 3`, `max_extra_rounds: 1`) and interpretations 1-9 approved.
2. `owned_paths` extended with the production and test paths listed under Scope.
3. Edits under `integrations/specsmd/test/**` are limited to tests that assert the removed record commit,
   `integrated_commit` or branch-name parsing.
