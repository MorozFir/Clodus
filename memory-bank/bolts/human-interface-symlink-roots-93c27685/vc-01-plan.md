---
stage: plan
bolt: human-interface-symlink-roots-93c27685
created: 2026-11-05T12:15:00Z
---

# Plan - human-interface

## Objective

Refuse a trusted topic worktree that resolves inside the bolt worktree. Two places accept it today:

- `topicLevel` in `trusted-root.ts` compares the real path of the topic worktree only with the worktree list and never with the bolt worktree, so a `git.topic_worktree` whose lexical path crosses a symlink into the bolt worktree is returned as `coordinatorRoot` (closes f-0a9981c3d95d).
- `decisionLogRoot` in `gate/loop/context.ts` skips a candidate only when its real path equals the bolt worktree, so a candidate located inside the bolt worktree is accepted as the decision log root (closes f-c2713ef207d4).

Stories: `topic-level-symlink-in-bolt-worktree`, `decision-log-root-inside-bolt-worktree`. Finding context: `memory-bank/bolts/human-interface-topic-worktree-93c27685/review-findings.md`.

## Criteria

### topic-level-symlink-in-bolt-worktree

- `topic-level-symlink-in-bolt-worktree#AC-1`: **Given** a worker in a bolt worktree whose lexical `git.topic_worktree` path contains a symlink that resolves, by real path, to the bolt worktree or inside it, **When** the trusted root is resolved, **Then** it is refused (f-0a9981c3d95d)
- `topic-level-symlink-in-bolt-worktree#AC-2`: **Given** a trusted topic worktree outside the bolt worktree, **When** resolved, **Then** the result is unchanged
- Edge cases: `none`

### decision-log-root-inside-bolt-worktree

- `decision-log-root-inside-bolt-worktree#AC-1`: **Given** a trusted topic worktree equal to or inside the bolt worktree (by real path), **When** `decisionLogRoot` in the gate loop context resolves the log root, **Then** it is rejected, not only on equality (f-c2713ef207d4)
- `decision-log-root-inside-bolt-worktree#AC-2`: **Given** a trusted topic worktree outside the bolt worktree, **When** resolved, **Then** the result is unchanged
- Edge cases: `none`

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/autonomy/trusted-root.ts`, `integrations/specsmd/src/gate/loop/context.ts`
- `test_globs`: `integrations/specsmd/src/autonomy/symlink-roots.test.ts`, `integrations/specsmd/src/autonomy/trusted-root.test.ts`, `integrations/specsmd/src/gate/loop/symlink-roots.test.ts`, `integrations/specsmd/src/gate/loop/context.test.ts`, `integrations/specsmd/testdata/human-interface-symlink-roots-93c27685/**`
- `stub_files`: none (no new exports; tests call `resolveTrustedLevel` and `authorizeGateDecision`, both exported today)
- Public interfaces touched: `resolveTrustedLevel(root, intent)` of `trusted-root.ts` (signature unchanged; a topic worktree inside the bolt worktree gives `fail-closed`), `authorizeGateDecision(ctx, request)` of `context.ts` (signature unchanged; the log root is never inside the bolt worktree)

Approach:

1. `topicLevel`: after the real path of the named topic worktree is computed, compare it with the real path of the bolt worktree `root`; when it equals `root` or lies below it, return `failClosed` with a reason that names the topic worktree and the bolt worktree. The check runs before the worktree list is walked, so neither the level nor the `coordinatorRoot` is taken from such a path.
2. `decisionLogRoot`: skip a candidate whose real path equals or lies below the real path of the bolt worktree (path containment, not equality); the next candidate (main work tree) or the existing `ConditionError` follows.
3. Containment is decided on real paths by relative-path computation, so `..`, sibling directories with a common name prefix (`wt` and `wt-other`) and a symlink in the lexical path give the correct answer.

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `topic-level-symlink-in-bolt-worktree#AC-1` | autonomy/symlink-roots.test.ts :: `resolveTrustedLevel` is `fail-closed` when `git.topic_worktree` is a symlink to the bolt worktree; to a directory inside it; reached through a symlink in a parent component of the path; equals the bolt worktree itself | red before the change |
| `topic-level-symlink-in-bolt-worktree#AC-2` | autonomy/symlink-roots.test.ts :: `resolveTrustedLevel` stays `trusted` with `coordinatorRoot` = topic worktree for a topic worktree outside the bolt worktree, also through a symlink that resolves outside, and for a sibling directory sharing a name prefix with the bolt worktree | guards against over-blocking |
| `decision-log-root-inside-bolt-worktree#AC-1` | gate/loop/symlink-roots.test.ts :: `authorizeGateDecision` does not log into a trusted root equal to or inside the bolt worktree (symlinked or not): the log root becomes the main work tree, or the decision is refused (exit 3) when the main work tree lacks the intent | red before the change |
| `decision-log-root-inside-bolt-worktree#AC-2` | gate/loop/symlink-roots.test.ts :: a trusted root outside the bolt worktree is still the log root | guards against over-blocking |

## Properties

- `topic-level-symlink-in-bolt-worktree#AC-1`: For any topic worktree path whose real path equals or lies below the real path of the bolt worktree, `resolveTrustedLevel` SHALL return `fail-closed`, whatever the lexical form of the path.
- `decision-log-root-inside-bolt-worktree#AC-1`: For any decision taken in a bolt worktree, the log root SHALL NOT equal and SHALL NOT lie below the real path of the bolt worktree.
- `topic-level-symlink-in-bolt-worktree#AC-2`, `decision-log-root-inside-bolt-worktree#AC-2`: For any topic worktree whose real path lies outside the bolt worktree, the result SHALL equal the result before the change.

## Security Surface

- Entry points: `git.topic_worktree` of `requirements.md` at the base commit of the bolt (read by `topicLevel`), the trusted level of `resolveTrustedLevel`, the log root of `authorizeGateDecision`.
- Trust boundaries: the bolt worktree (worker-writable, symlinks can be created in it) to the coordinator work tree that holds `events.jsonl` and the autonomy level.
- Sinks: `resolveLevel(topicWorktree, intent)` (level read from files the worker controls when the topic worktree is inside the bolt worktree) and `appendEvent(root, intent, ...)` (decision lines written into a tree the worker controls).

## Loop Settings

- Review: one review round after the green gate, at the end of the bolt (`loop.rule_version` 2 of the snapshot)
- `max_fix_passes`: 1 (project default)
- Justification: two production files, four criteria, small change to a trust-boundary check; the default fix pass is enough.

## Loop Overrides

none

## Prior Decisions

none consulted that constrain this bolt (`memory-bank/standards/decision-index.md` not required by the brief; finding context is `memory-bank/bolts/human-interface-topic-worktree-93c27685/review-findings.md`).
