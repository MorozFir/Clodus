# Verification note: methodology-docs-skills-44ef99e2

Simple bolt, no gate. Each criterion is checked against the changed files.

## coordinator-loop-skill

| # | Criterion | Result | Where |
|---|-----------|--------|-------|
| 1 | Loop order in the construction agent; "Never auto-select" replaced; single-bolt mode kept | met | `agents/construction-agent.md` (On Activation, Construction Workflow); `skills/construction/bolt-list.md` |
| 2 | bolt-start names backends, rule from `aidlc-run start`, spawn spec / argv, decision table link | met | `bolt-start.md` step 7 |
| 3 | inbox / answer; no `orca terminal send|read`, `check --all`, watcher | met (the names appear only as prohibited) | `bolt-start.md` step 7 |
| 4 | `decide-allowed` first, `ask-human` / `allow`, `decided-by: coordinator`, push/MR human | met | `construction-agent.md` item 5; `bolt-start.md` step 7 |
| 5 | One delegation model; commands exist in CLI | met; `plan|next|state|cleanup|ask|inbox|answer` options taken from the sources of the scheduler and questions modules, behaviour as defined by `aidlc-run-wiring` | `bolt-start.md` step 7 |
| 6 | Verification roles under `orca` / `subagent`; human-only commands refused for `AIDLC_ROLE=worker` and subagents | met | `tdd-verified-construction-bolt.md` Role Models item 3, Escalation options |
| 7 | Step 10: `aidlc-run finish` integrates, session bolt needs none, matches `bolt-complete.cjs` | met | `bolt-start.md` step 10; `scripts/bolt-complete.cjs` |
| 8 | Restart: `state` and `inbox` before `start` | met | `construction-agent.md`; `bolt-start.md` step 7 |
| 9 | `bolt-complete.cjs` commits only | met; tests of the script updated | `scripts/bolt-complete.cjs`, `test/vendored-git-wiring-*.test.ts` |
| 10 | Subagent bolts: coordinator spawns roles, no nested spawns, full profile on `orca` | met | `bolt-start.md` step 7; bolt type Role Models item 3 |
| 11 | Coordinator-started bolt still sets `in-progress` and `started` | met | `bolt-start.md` step 6 |

Bound decisions also written: `max_parallel_bolts` 5; `verification.stub_files` before `aidlc-gate init` (bolt type Overview, `bolt-plan.md` validation); `withTestRunLock` section "Test Run Serialization"; `review: end-of-bolt` option "Review mode" (default unchanged) and item 9 of the coordinator loop; "legacy" wording removed from `bolt-start.md`.

## fix-round-severity-policy

| # | Criterion | Result | Where |
|---|-----------|--------|-------|
| 1 | Low edge-case-only finding never selected for `resume --fix`; settled at CP-C | met | bolt type, "Disposition policy" rule 1 |
| 2 | Coordinator recommendation excludes them from the fix round | met | bolt type rule 1 (recommended option of a decision escalation) |
| 3 | Also reported by security/functional, or load-bearing: rule does not apply | met | rule 2 |
| 4 | `docs/en|ru/verification/` described identically | out of this bolt (methodology-docs-guide-44ef99e2) |

## tool-level-enforcement

| # | Criterion | Result | Where |
|---|-----------|--------|-------|
| 1 | coding-standards states tool-level principle; text-guard bypasses are documented limits | met | `memory-bank/standards/coding-standards.md` "Security and Enforcement" |
| 2 | Inception skills ask for the enforcement point in the same bolt | met | `skills/inception/units.md` step 8; `bolt-plan.md` step 9 |
| 3 | Disposition: obfuscation-only text-guard bypass -> `accepted` documented limit | met | bolt type rule 3 |
| 4 | `docs/en|ru` security section | out of this bolt (methodology-docs-guide-44ef99e2) |

## Vendored stack and tests

- `aidlc-sync verify`: drift 0; patches `coordinator-loop-skills`, `coordinator-loop-skills-agent`, `coordinator-loop-skills-start` added.
- Tests (through `testlock.sh`): `test`, `src/shared`, `src/hook` of `integrations/specsmd`: 418 files, 5400 passed, 1 skipped.
- Tests changed with the script contract: `vendored-git-wiring-construction`, `-fix-round-1`, `-fix-round-1b`, `model-selection-wiring`.
