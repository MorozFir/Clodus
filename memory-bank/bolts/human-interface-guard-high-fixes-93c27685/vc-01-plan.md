---
stage: plan
bolt: human-interface-guard-high-fixes-93c27685
created: 2026-11-03T15:10:00Z
---

# Plan - human-interface

## Objective

Close the two high findings left open by `human-interface-guards-93c27685` (intent `parallelisation-followups-93c27685`):
f-b2cca47e5002 (`sed` label ended at `}` hides a write after `;`) and f-4964e6c868b2 (`resolveCoordinatorRoot` falls back
to the bolt worktree). Story: `guard-high-findings-fix`. Each finding gets a repro test that fails before the change.

## Criteria

### guard-high-findings-fix

- `guard-high-findings-fix#AC-1`: **Given** a `sed` script whose `b`, `t`, `T` or `:` label is followed by `}` and a text command (`a`, `i`, `c`) and then `;` with a `w`, `W`, `e` or `s///w` command, **When** the worker read rule checks it, **Then** the script is a problem under every reading of where the label ends; scripts that only print stay allowed (f-b2cca47e5002)
- `guard-high-findings-fix#AC-2`: **Given** a worker in a bolt worktree whose trusted topic root cannot be resolved (`fail-closed`), **When** `aidlc-run ask` or an answer command resolves the coordinator root, **Then** it fails with the reason and never uses the bolt worktree as the coordinator root (f-4964e6c868b2)
- `guard-high-findings-fix#AC-3`: **Given** a worker in a bolt worktree whose topic is trusted, **When** the coordinator root is resolved, **Then** it is the topic worktree, unchanged
- Edge cases: `none`

## Interpretation and design decisions

| Finding | Criterion | Design |
|---------|-----------|--------|
| f-b2cca47e5002 | AC-1 | `labelEnd` ends a label at the earliest of blank, `;`, newline, `}`. For `b}a;w f` that reading makes `a;w f` a text command and hides `w f`; GNU sed ends the label at a blank or `;`, so `}a` is the label and `w f` runs. `sedScriptProblem` checks both readings: on a label command whose GNU end differs from the earliest end, the script from the GNU end is checked as well and its problem is returned. Checks are memoised by start offset, so a script of many labels is scanned in linear time |
| f-4964e6c868b2 | AC-2, AC-3 | `resolveCoordinatorRoot` in a bolt worktree (`worktreeKind` not `other`) throws `AidlcError` with the `fail-closed` reason of `resolveTrustedLevel` instead of returning `root`; a trusted result returns `coordinatorRoot` unchanged. A trusted result without `coordinatorRoot` (branch read only) is also refused, because `root` is the bolt worktree |

The callers `ask.ts` and `commands.ts` let the error propagate to the command exit; they are not changed.

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts`; changes are limited to `owned_paths`:
  `integrations/specsmd/src/hook/worker-read-forms.ts`, `integrations/specsmd/src/run/questions/worktrees.ts`
- `test_globs`: profile defaults; new tests live in `integrations/specsmd/src/hook/guard-high-fixes.test.ts` (A) and
  `integrations/specsmd/src/run/questions/guard-high-fixes.test.ts` (B); fixtures, if any, in
  `integrations/specsmd/testdata/human-interface-guard-high-fixes-93c27685/**`
- `stub_files`: `[]`. Both fixes change the behaviour of existing exported functions (`sedScriptProblem`,
  `resolveCoordinatorRoot`), so the tests compile against the current signatures
- Public interfaces touched: `sedScriptProblem` / `sedReadProblem` (worker read rule), `resolveCoordinatorRoot`
  (`aidlc-run ask`, `aidlc-run answer`)

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `guard-high-findings-fix#AC-1` | A :: reports a write after a label ended at a closing brace and a text command | `b}a;w f`, `t}i;W f`, `T}c;e ls`, `:}a;s/x/y/w f` |
| `guard-high-findings-fix#AC-1` | A :: reports the same scripts through the sed read rule | `sedReadProblem(["-n", script])` |
| `guard-high-findings-fix#AC-1` | A :: still allows scripts that only print | `b}a;p`, `/x/{b};p`, `:a;N;ba` |
| `guard-high-findings-fix#AC-2` | B :: throws with the fail-closed reason in a bolt worktree whose topic cannot be resolved | never returns the worktree path |
| `guard-high-findings-fix#AC-3` | B :: returns the topic worktree in a bolt worktree whose topic is trusted | unchanged behaviour |

## Properties

- `guard-high-findings-fix#AC-1`: For any label command `L` in `{b, t, T, :}`, any text command `X` in `{a, i, c}` and any write or run command `W` in `{w f, W f, e cmd, s/x/y/w f}`, `sedScriptProblem` of `L}X;W` SHALL be non-null (covered by a table of the cross product, not by a generator: the domain is a finite set).

## Security Surface

- Entry points: the command line of a worker Bash call (`sed` script) read by `aidlc-hook pre-tool-use`; `--intent` of `aidlc-run ask|answer` run in a bolt worktree.
- Trust boundaries: the `sed` script and `requirements.md` of the bolt worktree are written by the worker; the topic branch of the repository is the trusted source (`resolveTrustedLevel`).
- Sinks: `sed` write and run commands (`w`, `W`, `e`, `s///w`) allowed by the read rule `sed -n`; `events.jsonl` appends of the question log in the resolved coordinator root.

## Loop Settings

- Review: one review round after the green gate, at the end of the bolt (`loop.rule_version` 2 of the snapshot)
- `max_fix_passes`: 1 (project default, kept)
- Justification: one story, 3 criteria, two small functions in two files, no new dependency; the default single fix pass fits.

## Loop Overrides

none

## Prior Decisions

none (`memory-bank/standards/decision-index.md` does not exist).
