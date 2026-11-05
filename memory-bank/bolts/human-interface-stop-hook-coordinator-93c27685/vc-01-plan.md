---
stage: plan
bolt: human-interface-stop-hook-coordinator-93c27685
created: 2026-11-05T12:35:00Z
---

# Plan - human-interface

## Objective

`mainStop` (`integrations/specsmd/src/hook/session.ts`) stops blocking the coordinator session for a bolt that a worker
runs in its own bolt worktree, and keeps blocking once per phase entry for a bolt that the session itself executes.
Story: `stop-hook-coordinator-session`.

## Criteria

### stop-hook-coordinator-session

- `stop-hook-coordinator-session#AC-1`: **Given** a main session in the topic worktree whose active bolt is isolated (own bolt worktree, run by a worker) and in an automatic phase, **When** the session stops, **Then** the stop is allowed and no state is mutated
- `stop-hook-coordinator-session#AC-2`: **Given** a main session that executes the bolt itself (sequential session bolt) in an automatic phase, **When** it stops, **Then** the stop is still blocked once per phase entry
- Edge cases: `none`

Interpretation fixed for the tests (derived from the story and `bolt_branches` rules in CLAUDE.md section 3): a bolt is
isolated for a session when the `git:` block of its `bolt.md` (schema `aidlc-git-state/v2`) names a `worktree` whose
real path differs from the real path of the work tree root of the session. A session bolt records the topic worktree
(the root of the session) in that field. A bolt without a readable `git:` block is treated as executed by the session
(block as before).

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts` (profile default); the change is confined to
  `integrations/specsmd/src/hook/session.ts`
- `test_globs`: profile defaults; new tests in `integrations/specsmd/src/hook/stop-hook-coordinator.test.ts`; fixtures,
  if any, under `integrations/specsmd/testdata/human-interface-stop-hook-coordinator-93c27685/`
- `stub_files`: `[]` (the fix changes the behaviour of the existing `mainStop`; no new exported symbol is needed, so the
  tests compile without stubs and fail with class `assertion`)
- Public interfaces touched: `mainStop(input, env): Promise<StopDecision>` (behaviour only, signature unchanged)

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `stop-hook-coordinator-session#AC-1` | `integrations/specsmd/src/hook/stop-hook-coordinator.test.ts` :: allows the stop and mutates no state for an isolated bolt, for every automatic phase | state.json bytes and history unchanged, no lock file written |
| `stop-hook-coordinator-session#AC-1` | `integrations/specsmd/src/hook/stop-hook-coordinator.test.ts` :: allows the stop of the coordinator when the isolated bolt worktree path is a symlink to a different directory | real-path comparison |
| `stop-hook-coordinator-session#AC-2` | `integrations/specsmd/src/hook/stop-hook-coordinator.test.ts` :: blocks once per phase entry for a session bolt whose recorded worktree is the session root | block once, then allow |
| `stop-hook-coordinator-session#AC-2` | `integrations/specsmd/src/hook/stop-hook-coordinator.test.ts` :: still blocks for a bolt without a git block | regression guard for unreadable record |
| `stop-hook-coordinator-session#AC-2` | `integrations/specsmd/src/hook/stop-hook-coordinator.test.ts` :: blocks for the session bolt when an isolated bolt of the same session is also active | the isolated bolt is skipped, the session bolt blocks |

## Properties

- `stop-hook-coordinator-session#AC-1`: For any automatic phase and any round, `mainStop` of a session whose root differs from the recorded worktree of the only active bolt SHALL return `allow` and leave `verification/state.json` byte-identical.

## Security Surface

- Entry points: Stop hook input (`cwd`, `stopHookActive`) read from the harness; `bolt.md` frontmatter of each active
  bolt (repository content, treated as data).
- Trust boundaries: the `worktree` value of `bolt.md` is read as a string and compared by real path only; it is never
  executed or used to write.
- Sinks: none added. The existing sink (state file write through `mutateState`) is reached less often. Risk to
  consider: a `bolt.md` that names a foreign worktree turns off the stop block for that bolt (fail-open); the block is
  a convenience guard, the gates enforce the phase rules.
- Not applicable: network, shell execution, new file writes.

## Loop Settings

- Review: one review round after the green gate, at the end of the bolt (`loop.rule_version` 2 of the snapshot)
- `max_fix_passes`: 1 (project default)
- Justification: one function changed in one file, two acceptance criteria, small security surface (a guard that fails
  open for a recorded foreign worktree); the default single fix pass is sufficient. The default is kept.

## Loop Overrides

none

## Domain Model (optional)

Not applicable.

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist: none.
