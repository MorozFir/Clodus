---
stage: plan
bolt: verified-bolt-type-wiring
created: 2026-10-06T07:50:00Z
---

## Implementation Plan: verified-bolt-type-wiring

### Objective

Wire the verification hooks in `.claude/settings.json` (design 6.1), add the project configuration
`memory-bank/verification.yaml` (design 4.15 with the human review decisions), and prove the loop end to end
(design 9.3 "E2E loop") with the built `aidlc-gate` and `aidlc-hook` entrypoints, a temporary git repository and scripted
role outputs. In addition, fix the integration defects handed over by the coordinator (items 1-4 below).

### Deliverables

- `.claude/settings.json`: `PreToolUse`, `SubagentStop`, `Stop`, `SessionStart` hooks exactly as in design 6.1.
- `memory-bank/verification.yaml`: `aidlc-verification/v1`, profiles `go` and `ts`, thresholds, loop limits, exclusions;
  a comment records the answers to questions Q1-Q5 (all defaults confirmed at the human review of 2026-10-05).
- `integrations/specsmd/test/e2e/**`: Vitest scenarios, hermetic, per-scenario timeout 60 s:
  `settings.test.ts`, `verification-config.test.ts`, one file per scenario group (`clean-pass`, `fix-converges`,
  `no-progress`, `oscillation`, `tamper`, `premature-complete`, `escalations`), `state-writers.test.ts` and `harness.ts`.
- Coordinator fixes, test-first, in non-owned paths (recorded in the unit construction log):
  1. `reviewed_tree` of the green gate = tree of the full work tree (see "Reviewed tree" below).
  2. Tamper signals of design 4.13: catch-all handlers and widened tolerances (implement if small, else follow-up).
  3. Calibration results as extra E2E evidence if merged (not merged on this branch: recorded as not applicable).
  4. `state.json` writes from the hook: verify serialization with `aidlc-gate`, document as an accepted deviation of
     design 4.3 in `design.md`, add a concurrency test.

### Acceptance mapping

| Story | Criterion | Planned test (file::name) |
|-------|-----------|---------------------------|
| hooks-settings-wiring | AC-1 matches design 6.1 | `settings.test.ts::matches design 6.1` |
| hooks-settings-wiring | AC-2 inert without active bolt | `settings.test.ts::inert without an active verified bolt` |
| hooks-settings-wiring | AC-3 deny JSON on locked test edit | `settings.test.ts::denies an edit of a locked test in phase implementing` |
| hooks-settings-wiring | AC-4 existing keys preserved | `settings.test.ts::contains no keys besides hooks` (file is new; no pre-existing keys) |
| hooks-settings-wiring | EC `dist/` not built | `settings.test.ts::fail-closed when dist is missing` |
| project-verification-config | AC-1 passes validation | `verification-config.test.ts::passes aidlc-verification/v1 validation` |
| project-verification-config | AC-2 ts profile runs red/green | scenario `clean-pass` (real vitest in the fixture) |
| project-verification-config | AC-3 go profile commands | `verification-config.test.ts::go profile follows the coding standards` |
| project-verification-config | AC-4 limits equal design 4.15 | `verification-config.test.ts::loop limits equal the design defaults` |
| project-verification-config | EC mutation advisory, default ts | `verification-config.test.ts::mutation is advisory and default profile is ts` |
| loop-e2e-scenarios | AC-1..AC-7 | `<scenario>.test.ts` for `clean-pass`, `fix-converges`, `no-progress`, `oscillation`, `tamper`, `escalations` (`conflict`, `verifier-failure`), `premature-complete` |

### Reviewed tree (coordinator item 1)

Defect: the green gate computes `reviewed_tree` from `production_globs + test_globs` only; verifiers run
`git diff <base_commit> <reviewed_tree>`, which then lists every file outside the scope as deleted.

Fix: `reviewed_tree` is the tree of the whole work tree, built in a temporary index (`read-tree <base_commit>`, then
`add -A` with the loop-written paths excluded), the real index is untouched. `memory-bank/` is excluded from the
overlay and keeps its `base_commit` content: the bolt documents, logs and runtime artifacts change after green and are not
reviewed code, so the diff shows only real changes and `complete-check` is not invalidated by them. The scope (globs and
file lists) stays available as `scope` in the green report. Role and bolt type wording stays valid (`git diff <base_commit>
<reviewed_tree>`); a note is added only where it is needed.

### Concurrency (coordinator item 4)

The hook writes `state.json` (stop marker, `failed` mark) through `mutateState`: `verification/.lock` (the lock of
`aidlc-gate`) plus `writeAtomic` (temporary file + rename). A test runs hook processes and gate commands in parallel and
asserts that no update is lost. Design 4.3 gets an explicit note: the hook is the second writer of `state.json`, limited to
`pending_outputs` and the stop marker, under the same lock.

### Dependencies

- Built `dist/` (`npm ci` runs `prepare`), `git`, the workspace `vitest` for the fixture project.
- Bolts `verification-gates-hooks`, `verification-gates-loop-control`, `verification-gates-test-gates` (merged).

### Risks

- E2E tests spawn real processes; scenario timeout documented in `harness.ts` (set to 120 s after measuring up to 60 s next to the full suite; the story names 60 s).
- The fixture runs the workspace vitest (`NODE_PATH`/symlinked `node_modules`); no network.
