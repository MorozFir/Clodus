---
stage: plan
bolt: human-interface-topic-worktree-93c27685
created: 2026-11-05T09:00:00Z
---

# Plan - human-interface

## Objective

Close f-45c73cae0411 (left open by `human-interface-guard-high-fixes-93c27685`): in a bolt worktree the trusted
topic worktree may resolve, by real path, to the bolt worktree itself or inside it, and `resolveCoordinatorRoot`
returns it as the coordinator root. Story: `topic-worktree-not-bolt-worktree`. The finding gets repro tests that fail
before the change.

## Criteria

### topic-worktree-not-bolt-worktree

- `topic-worktree-not-bolt-worktree#AC-1`: **Given** a worker in a bolt worktree whose trusted topic worktree (or a relative `git.topic_worktree`) resolves, by real path, to the bolt worktree itself or inside it, **When** `aidlc-run ask` or an answer command resolves the coordinator root, **Then** it fails with the reason (f-45c73cae0411)
- `topic-worktree-not-bolt-worktree#AC-2`: **Given** a trusted topic worktree outside the bolt worktree, **When** resolved, **Then** the result is unchanged
- Edge cases: `none`

## Interpretation and design decisions

| Finding | Criterion | Design |
|---------|-----------|--------|
| f-45c73cae0411 | AC-1 | `topicLevel` returns `coordinatorRoot: canonical(resolve(root, git.topic_worktree))` when the named directory exists, also when no listed worktree on the topic branch has that path (branch-read branch). A relative name (`.`, `memory-bank`) or a symlink therefore yields the bolt worktree or a path inside it. `resolveCoordinatorRoot` compares `canonical(coordinatorRoot)` with `canonical(root)` and throws `AidlcError("coordinator-root", ...)` naming the resolved path, the bolt worktree and the trusted source when the result equals or lies inside `root` |
| f-45c73cae0411 | AC-2 | A trusted result outside `root` is returned unchanged (existing behaviour of `guard-high-findings-fix#AC-3`) |

The check lives in `resolveCoordinatorRoot` (the single resolver used by `ask.ts` and `commands.ts`), so both
`aidlc-run ask` and the answer commands fail through the propagated `AidlcError`; the callers are not changed.
`trusted-root.ts` is outside `owned_paths` and is not changed.

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts`; changes are limited to `owned_paths`:
  `integrations/specsmd/src/run/questions/worktrees.ts`
- `test_globs`: profile defaults; the new tests live in `integrations/specsmd/src/run/questions/topic-worktree.test.ts`;
  fixtures, if any, in `integrations/specsmd/testdata/human-interface-topic-worktree-93c27685/**`
- `stub_files`: `[]`. The fix changes the behaviour of the existing exported function `resolveCoordinatorRoot`, so the
  tests compile against the current signature
- Public interfaces touched: `resolveCoordinatorRoot` (`aidlc-run ask`, `aidlc-run answer`)

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `topic-worktree-not-bolt-worktree#AC-1` | topic-worktree.test.ts :: throws when the relative topic worktree resolves to the bolt worktree or inside it | `git.topic_worktree: .` and a sub directory, resolved against the bolt worktree |
| `topic-worktree-not-bolt-worktree#AC-1` | topic-worktree.test.ts :: throws when a symlink resolves the topic worktree into the bolt worktree | real-path comparison |
| `topic-worktree-not-bolt-worktree#AC-1` | topic-worktree.test.ts :: aidlc-run ask and answer fail with the reason and write no log | commands through `run` |
| `topic-worktree-not-bolt-worktree#AC-2` | topic-worktree.test.ts :: returns a topic worktree outside the bolt worktree unchanged | absolute path outside; sibling directory with a name that shares the bolt worktree prefix is not inside |

## Properties

- `topic-worktree-not-bolt-worktree#AC-1`: For any trusted topic worktree path `p` and bolt worktree `w`, `resolveCoordinatorRoot` SHALL throw when `realpath(p)` equals `realpath(w)` or lies inside it, and SHALL return `p` otherwise (covered by a table of the finite set of path relations, not by a generator).

## Security Surface

- Entry points: `--intent` of `aidlc-run ask|answer` run in a bolt worktree.
- Trust boundaries: `requirements.md` of the bolt worktree is written by the worker, the base commit copy of it is trusted (`git.topic_worktree` relative to the bolt worktree is taken from it); the topic branch of the repository is the trusted source.
- Sinks: the append to `events.jsonl` of the question log in the resolved coordinator root; a coordinator root inside the bolt worktree would place the log and the answers in a tree the worker can write.

## Loop Settings

- Review: one review round after the green gate, at the end of the bolt (`loop.rule_version` 2 of the snapshot)
- `max_fix_passes`: 1 (project default, kept)
- Justification: one story, 2 criteria, one function in one file, no new dependency; the default single fix pass fits.

## Loop Overrides

none

## Prior Decisions

none (`memory-bank/standards/decision-index.md` does not exist).
