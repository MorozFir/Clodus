---
stage: plan
bolt: verification-docs-design-sync
created: 2026-10-08T17:58:10Z
---

## Implementation Plan: verification-docs

### Objective

Close the intent `verification-agents`: make `design.md` describe the implemented system, make the status hierarchy
consistent with the review record in every bolt, and close the inception log with a construction summary.

### Deliverables

- `memory-bank/intents/verification-agents/design.md`: "Changed in construction" notes in the sections changed by the
  accepted deviations and decisions; section 10 with the follow-ups; frontmatter `updated`.
- `memory-bank/intents/verification-agents/{requirements.md,units.md,system-context.md}`: status fields; `units.md`
  lists the bolts and stories appended in construction.
- `memory-bank/intents/verification-agents/units/*/unit-brief.md`: story tables list every story with status
  `Complete`; bolt lists include the appended bolts.
- `memory-bank/story-index.md`: every story `[x]`, counts updated.
- `memory-bank/bolts/*/bolt.md`: "Code reviewed" ticked with the review record.
- `memory-bank/maintenance-log.md`: status changes of this bolt.
- `memory-bank/intents/verification-agents/inception-log.md`: checkpoints CP3/CP4, frontmatter, section
  "Construction closure".
- `memory-bank/bolts/verification-docs-design-sync/checks/design-sync.test.mjs`: acceptance checks of the three stories.

### Dependencies

- `verifier-agents-tuning`, `verification-gates-review-fixes`: complete and merged in the topic branch; their
  walkthroughs, stories and the calibration reports are the inputs.
- Final review of the intent, round 1 (summary of the review run): review record and follow-ups.

### Technical Approach

Source per design section (each change gets one "Changed in construction (<bolt>)" note; decision rows and questions
are kept and their outcome is appended):

| Design section | Change | Source |
|----------------|--------|--------|
| 0 | outcome notes for D8/D9 (work set, second state writer) and new rows D11-D14 (calibration thresholds, default type kept, `attack` nullable, trust model) | inception-log Human review, tuning bolt, calibration bolt, review-fixes |
| 1 | owners of the bolts appended in construction | construction logs |
| 2.2, 6.1 | root resolution: outermost ancestor with a bolt state, bounded by `CLAUDE_PROJECT_DIR` | hook-root-anchoring |
| 3.5, 3.8 | containment and link refusal, `.git` excluded from `--source dir`, validated upgrade state | sync-symlink-refusal, upgrade-state-validation, upgrade-source-dir-excludes-git |
| 4.3 | `decide` sets `extending-tests` | deviation 4 |
| 4.5, 4.12 | expected criteria of the red gate from `vc-01-plan.md` | red-gate-plan-criteria-coverage |
| 4.7, 7.2 | `decide` sets the phase; idempotent `ingest` | deviation 4, ingest-idempotent-retry |
| 4.8 | work set `W(r) = LB(r) + RR(r)`, reason `repro-required` | deviation 3 |
| 4.14 | surviving mutants under `gate_advisory`; fixed diff prefixes and the parse check | deviation 5, diff-prefix-and-empty-parse-gate |
| 4.15 | `test_globs` of the project file, optional profile keys and flat overrides, trust model | deviation 9, test-support-locked-globs, trusted-commands-documentation |
| 5.2 | model and `maxTurns` notes of the final review | review summary, process observations 2 and 4 |
| 5.4 | coverage severity rule, one finding per root cause, scope as `needs_decision` | functional-severity-root-cause |
| 5.6 | coverage severity adjustment, backstop rule | refuter-coverage-severity |
| 5.9 | corpus, runbook, runs 1 and 2, thresholds, default type decision | deviation 10, calibration and tuning bolts |
| 6.3 | redirect operators, `cd` tracking, wrapper options, full-argument test commands, tree-wide commands, the backstop wording | deviation 7, review-fixes stories |
| 6.4, 6.5 | second state writer reference; internal error denies every write tool | deviations 1 and 8 |
| 7.1 | additional options | deviation 6 |
| 8.1 | `attack: null` accepted for non-security roles | calibration bolt (final review F1) |
| 8.3 | round-2 low/info findings advisory instead of `suppressed: convergence-low` (open review question) | review summary N5 |
| 10.1, 10.2, new 10.3 | risk mitigations updated; outcome of every question; follow-ups | review summary, reports |

JSON contract blocks of 5.6 and 8.1, the "Lenses" sentence of 5.6, the confidence bands of 5.3 and the exclusion line of
4.15 are kept verbatim, because the checks of `verifier-agents-shared-contract` and `verifier-agents-security` read them.

Statuses: `bolt-complete.cjs` of this bolt sets stories, the unit and the intent; `status-integrity.cjs` and
`artifact-validator.cjs` are run afterwards and must report 0. Table statuses and "Code reviewed" are edited by hand and
logged in `maintenance-log.md`.

Test-first: `checks/design-sync.test.mjs` (node:test) is written from the acceptance criteria and run before any
change; it must fail on the missing notes, follow-ups, statuses and closure section.

### Acceptance Criteria

- [ ] design-construction-sync AC-1..AC-6 and edge cases (checks `design-construction-sync`)
- [ ] intent-status-closure AC-1..AC-5 (checks `intent-status-closure`; validator and status-integrity output)
- [ ] inception-construction-closure AC-1..AC-5 (checks `inception-construction-closure`)
- [ ] checks of all earlier bolts unchanged in result; `npm run check` exit 0
