---
stage: implement
bolt: git-model-integration-44ef99e2
created: 2026-10-20T01:20:00Z
---

# Implementation Notes - git-model

## Summary

`aidlc-git integrate` now writes exactly one `--no-ff` merge commit whose message ends with the trailer paragraph
`Bolt: <bolt-id>` / `Intent: <intent-id>`; the record commit, the `integrated_commit` write and the `bolt-integrated`
row are gone, and the result carries `merge_commit` and `removed` only. The integrated state of a bolt is read from the
history of the topic branch by one shared lookup (exact `Bolt` trailer or the historical subject
`merge(<intent>): integrate bolt <bolt>`), used by `bolt start`, `status`, `intent finish` and the rerun path of
`integrate`. New: `integrate --continue`, `aidlc-git sync`, the verify loop gate of `integrate` and `sync`, the Bash guard
rule against merges into a bolt branch, and `BranchClassification` reduced to `kind` and `problems`.

## Files Changed

- [x] `integrations/specsmd/src/git/state/integration.ts` - stub replaced: one `git log --topo-order` walk of
  `refs/heads/<topic>` (or `HEAD` when that branch is absent) with the subject, parent list and trailers of each
  commit; `IntegrationHistory` answers lookups of many bolts from one walk, `integrationOf` is the single-bolt form;
  only the exact trailer key `Bolt` with a value equal to the id, or the exact historical subject, counts; a failed
  walk is a refusal (exit 3). The `NotImplementedError` class is removed.
- [x] `integrations/specsmd/src/git/state/verify-loop.ts` - stub replaced: `activeVerifyLoops` lists the bolts whose
  `bolt.md` in the topic worktree names the intent, reads `verification/state.json` from the topic worktree, from every
  worktree that has the bolt branch checked out (`bolt/<id>`, the recorded branch, or a branch its own `bolt.md`
  records) and from the tip of the recorded branch or `bolt/<id>` when no worktree has it; invalid JSON, a missing or
  unknown phase or an unreadable file is a refusal naming the file; an optional selector restricts the bolts. Phases
  come from `src/gate/loop/types.ts` (read-only import). The `NotImplementedError` class is removed.
- [x] `integrations/specsmd/src/git/commands/integrate.ts` - session bolts (recorded branch equal to the topic branch)
  return `mode: session`, `merge_commit: null` when complete, exit 3 otherwise, exit 2 with `--continue`; verify loop
  gate for the bolt itself and session bolts of the intent; rerun path accepts only a merge commit found by the lookup
  whose bolt branch is contained in the topic; a contained branch without such a merge is refused with the reset and
  `--continue` guidance; conflict output lists the files and the resolution procedure on the topic branch;
  `--continue` checks `MERGE_HEAD` against the bolt tip, unmerged paths and unstaged or untracked changes, then commits
  the staged merge with the integration message and the paths of the merge result against the first parent.
- [x] `integrations/specsmd/src/git/commands/integrate-resolve.ts` - the recorded branch is checked by comparing it
  with `bolt/<bolt-id>` and with the old work branch built by `buildBranchName` (no length limit, old-form branches stay
  integrable); `recordedIntegration` replaced by `integrationMerge` (lookup, merge commits only) and `containedInTopic`.
- [x] `integrations/specsmd/src/git/commands/sync.ts` (new) - `aidlc-git sync --intent <id> [--no-fetch]`: topic branch
  and clean topic worktree required (exit 3), active verify loops refuse (exit 3), fetch failure exit 5, missing remote
  target exit 3, local target used only with `--no-fetch`, "up to date" without a commit, one `--no-ff` merge with
  subject `merge(<intent>): merge <target> into <topic>`, conflict aborted with exit 6.
- [x] `integrations/specsmd/src/git/cli.ts` - registers `sync`.
- [x] `integrations/specsmd/src/git/commands/status.ts` - bolt state from the topic history: `integrated` when the
  lookup finds a commit and the branch is absent, is the topic branch or is contained in the reference ref; `unmerged`
  for a branch with commits after it or a live branch without it; `missing` otherwise; `unknown` with a warning naming
  the bolt when the walk fails. Entries report `merge_commit` instead of `integrated_commit`. Branch tips are read only
  for recorded branches, `bolt/<id>` and the built old work branch; no id is parsed out of a branch name.
- [x] `integrations/specsmd/src/git/finish/checks.ts` - integration check per bolt with a git block through the lookup
  on the topic branch; the branch check reads only the branches recorded in `git.branch` of the intent's `bolt.md`
  files (local and remote-tracking) that `HEAD` does not contain.
- [x] `integrations/specsmd/src/git/commands/topic-file.ts` - passes the topic branch to the finish checks.
- [x] `integrations/specsmd/src/git/commands/start.ts` - dependency check and already-integrated refusal from the topic
  history (intent of the required bolt from its `bolt.md` at the topic tip, else the intent of the starting bolt);
  leftover `integrated_commit` ignored.
- [x] `integrations/specsmd/src/git/rules/branch-names.ts` - `BranchClassification` has only `kind` and `problems`;
  validation of the names is unchanged.
- [x] `integrations/specsmd/src/git/ids/check.ts` - the old work branch of a hashed bolt is matched by building it from
  the bolt id and each topic/intent pair around the built marker `--construction--<segment>--` and comparing names.
- [x] `integrations/specsmd/src/git/messages/templates.ts` - bolt integration messages end with the `Bolt`/`Intent`
  trailer paragraph; the record message and its input type are removed; new sync message template.
- [x] `integrations/specsmd/src/hook/git-rules.ts` - new rule `bolt-merge`: on a branch classified `bolt`, `git pull` and
  every `git merge` other than `--abort`, `--quit`, `--continue` are denied with the topic-branch resolution guidance.

## Decisions

- **One history walk per command**: `status` and `intent finish` read the topic history once and look up every bolt in
  memory, instead of one `git log` per bolt; `integrationOf` keeps the single-bolt interface of the stub.
- **Trailer parsing by git**: trailers come from `%(trailers:only,unfold)`, so the trailer block is what
  `git interpret-trailers` recognises; the key is compared case-sensitively and the value exactly.
- **Gate scope of integrate**: only the integrated bolt and the session bolts of the intent are read, so an active loop
  of another isolated bolt does not block an unrelated integration; `sync` reads every bolt of the intent.
- **Bolts of the intent for the gate**: taken from the `bolt.md` files of the topic worktree, because `bolt start`
  requires the bolt record at the topic tip; branch names are never parsed into ids.
- **Session integrate**: the gate check also applies to a complete session bolt before reporting `mode: session`.

## Deviations

None.

## Conflicts Raised

- `integrations/specsmd/src/git/commands/integrate-single-merge.test.ts::integration of an isolated bolt >
  single-merge-integration#AC-5 after a removal that fails behind the merge a rerun finds the trailer merge, adds no
  commit, finishes the removal and exits 0` (criterion `single-merge-integration#AC-5`): the Orca double of the test
  rejects its first removal without recording it (the override does not reach the recording base method), so
  `orca.removed` holds only the removal of the rerun; the assertion expects two recorded removals, which would require
  a second Orca removal of an already removed worktree, outside the criterion. Every other assertion of the test passes.
  Recorded as conflict `c-fa505e3037e1`; the phase is `awaiting-human` until a human resolves it.

## Round 1 fixes

Fix round after verification round 1 (lock epoch 3). No test file, no dependency and no public interface changed.

### Files changed

- `integrations/specsmd/src/hook/git-rules.ts`: `checkBoltMerge`.
- `integrations/specsmd/src/git/state/verify-loop.ts`: `intentBolts`, `stateSources`, new helper `worktreePresent`.
- `integrations/specsmd/src/git/state/integration.ts`: log format and `parseLog` of `IntegrationHistory`.
- `integrations/specsmd/src/git/commands/integrate.ts`: `mergeBranch`, `continueMerge`, `integrate`; `readMergeHead`
  replaced by `readMergeHeads`.
- `integrations/specsmd/src/git/commands/sync.ts`: the sync merge invocation.

### Decisions

- **f-0b59373b9995, f-01b343c2a7a4**: on a bolt branch `git merge` is allowed only when its arguments after the
  subcommand are exactly one of `--abort`, `--quit`, `--continue`; a control word as an option value (`-m`, `-F`) or
  next to any other argument no longer exempts the command, so every merge of a ref and every `git pull` is denied.
- **f-04cb6f4c050e, f-78b728db55a6**: a registered worktree whose directory does not exist (not pruned) is ignored as a
  state source and does not mark its branch as checked out, so the state file is read at the tip of the recorded branch
  or of `bolt/<bolt-id>`. Any stat failure other than a missing path is refused (exit 3) naming the directory.
- **f-e3cd6f6a1f75, f-3e78bdd288e6**: `intentBolts` fails closed with the same rule as `assertNoActiveSession` of
  `bolt start`: a `bolt.md` that cannot be read (other than missing) or parsed, or whose `intent` key is missing or not a
  string, is refused (exit 3) naming the file when the bolt id carries the hash of the intent; the same record of a bolt
  with another hash is skipped. A failure to list `memory-bank/bolts` other than a missing directory is refused too.
  Both `sync` and `integrate` (also `integrate --continue`) reach this check before any merge.
- **f-cdff0a52bd65**: the integration merge of `integrate` and the merge of `sync` pass `--no-log`, so a `merge.log`
  setting does not append a shortlog after the trailers. `integrate --continue` already commits with the message file,
  which `merge.log` does not change.
- **f-476c9280d206**: `integrate --continue` reads every line of the `MERGE_HEAD` file (located with
  `git rev-parse --git-path MERGE_HEAD`) and refuses (exit 3) when it holds more than one commit, listing them; the
  merge in progress is left untouched.
- **f-6ae7d315ebb4**: the history walk prints its fields separated and ended by NUL (`%x00`), a byte git does not keep
  in commit text, instead of RS/US; records are parsed as fixed groups of four fields, and a record whose commit or
  parents are not full object ids (40 or 64 hex), or trailing output that is not a whole record, is refused (exit 3).
- **f-a6ceac78dc14 (accepted, decision)**: `integrate --continue` with `bolt_integration: pr` is refused (exit 3) right
  after the configuration is loaded, before any resolution, commit or removal; the merge in progress stays as it is.

### Verification

- Targeted run of the five epoch 3 test files: 23 passed.
- `src/git` and `src/hook` suites: 149 files, 2431 passed, 1 skipped; wiring tests under `test/` touching git
  commands and `test/e2e`: 14 files, 55 passed.
- `tsc --noEmit`, `eslint . --max-warnings 0` and `prettier --check`: clean.

## Round 2 fix

Finding f-41f33fe8220b, locked repro tests `src/git/state/integration-signature.test.ts` (lock epoch 4).

### Files changed

- `integrations/specsmd/src/git/state/integration.ts`: `IntegrationHistory.read` passes `--no-show-signature` to
  `git log`, with a bilingual comment on why.

### Decisions

- The history walk now overrides `log.showSignature`, so the verification lines of signed commits no longer reach
  stdout ahead of the records; `integrationOf` and its callers in `status.ts`, `finish/checks.ts`,
  `integrate-resolve.ts` and `start.ts` all read history through `IntegrationHistory.read` and get the fix together;
  `sync.ts` does not walk the log.
- The other display settings need no flag: the explicit `--format` overrides `format.pretty`, and the format has no
  `%d`, `%N` or `%C` placeholders, so decoration, notes and colour settings do not change the output.
- The other git invocations added by this bolt were checked: `rev-list --merges --parents` in `status.ts` is plumbing
  and does not read `log.*` settings; `show <ref>:<path>` in `start.ts`, `status-sources.ts` and `verify-loop.ts`
  prints a blob, which carries no signature; `for-each-ref --format=%(refname)` and `merge-base --is-ancestor` print
  no commit records. None of them was changed.

### Verification

- `src/git/state/integration-signature.test.ts`: 2 passed.
- `src/git/state` with the `status*` and `finish*` test files of `src/git/commands`: 16 files, 133 passed.
- `tsc --noEmit`, `eslint` with zero warnings and `prettier --check`: clean.

## Green Gate

- Last green report: not run by the implementer (the orchestrator runs `aidlc-gate green`)
- Attempts in this round: 0

## Dependencies Added

None.

## Developer Notes

- A full local run of the suite also fails two launcher mode tests (`src/shared/launchers.test.ts`,
  `src/models/cli/launcher.test.ts`: mode 0775 instead of 0755); they depend on the file mode of the worktree checkout
  and touch no file of this bolt.
- `src/metrics/**` still counts historical record commits; unchanged by plan.
