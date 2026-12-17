---
id: decision-kind-rules
unit: human-interface
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: human-interface-autonomy-44ef99e2
implemented: true
---

# Story: decision-kind-rules

## User Story

**As a** coordinator session deciding whether to answer a question itself
**I want** one deterministic rule table that maps a decision kind and the effective autonomy level to "coordinator" or
"human"
**So that** the coordinator never decides more than the developer delegated, and the rule behind each decision is named

## Acceptance Criteria

- [ ] **Given** the rule table, **When** `aidlc-run decide-allowed --intent <intent> --kind <kind> --json` runs for each
  of the 21 pairs of level (`supervised`, `assisted`, `autonomous`) and kind (`checkpoint`, `disposition`,
  `procedural`, `push-mr`, `spec-wrong`, `abort`, `scope`), **Then** it exits 0 and prints
  `{"kind","level","decision","rule"}` with `decision: "coordinator"` exactly for (`assisted`, `procedural`),
  (`autonomous`, `checkpoint`), (`autonomous`, `disposition`), (`autonomous`, `procedural`) and `"human"` for the other
  17 pairs
- [ ] **Given** kind `push-mr`, `spec-wrong`, `abort` or `scope`, **When** `decide-allowed` runs at any level,
  **Then** `decision` is `"human"` and `rule` is `always-human.<kind>`; for the other kinds `rule` is
  `<level>.<kind>`
- [ ] **Given** `--command "<argv>"` instead of `--kind`, **When** `decide-allowed` runs, **Then** the kind is derived:
  `aidlc-gate checkpoint` (any `--name`, with or without `--reject`) and `aidlc-gate lock --upstream` -> `checkpoint`;
  `aidlc-gate finding accept`, `aidlc-gate resume` (with or without `--extra-round`/`--fix`), `aidlc-gate budget` and
  `aidlc-gate conflict resolve --as test-wrong|implementation-wrong` -> `disposition`;
  `aidlc-gate conflict resolve --as spec-wrong` -> `spec-wrong`; `aidlc-gate abort` -> `abort`; `git push` and
  `gh pr create` -> `push-mr`; the output carries `"derived_from":"command"`
- [ ] **Given** `--command` together with `--kind procedural`, **When** the derived kind is `disposition` from
  `conflict resolve --as test-wrong|implementation-wrong` or `resume`, **Then** the kind `procedural` is accepted (lint
  fix, test-structure defect, consequence of an earlier human decision); **When** the derived kind is `checkpoint`,
  `spec-wrong`, `abort` or `push-mr`, **Then** it exits 3 with `a <derived> decision cannot be declared procedural`
- [ ] **Given** an unknown `--kind`, a `--command` that is not a human-decision command, or neither option, **When**
  `decide-allowed` runs, **Then** it exits 2 and prints nothing on stdout
- [ ] **Given** the intent level is switched from `assisted` to `autonomous` with `aidlc-run autonomy set`, **When**
  `decide-allowed --kind checkpoint` runs right after, **Then** it returns `"coordinator"` with
  `rule: "autonomous.checkpoint"` and `"level":"autonomous"`
- [ ] **Given** `aidlc-run autonomy get --intent <intent> --json`, **When** it runs, **Then** its output includes
  `"rules"`: the map of the seven kinds to `coordinator|human` for the effective level, produced from the same table
  that `decide-allowed` uses
- [ ] **Given** `aidlc-gate budget` or `aidlc-gate resume --extra-round` at level `autonomous`, **When** `decide-allowed` is asked while at least one load-bearing finding is open and no round of the budget is left, **Then** it returns `ask-human` with rule `always-human.budget-exhausted-load-bearing`; otherwise it returns `allow` with rule `autonomous.disposition` (CP3 decision 3)

## Technical Notes

- One table in `integrations/specsmd/src/run/autonomy/rules.ts`; `decide-allowed`, `autonomy get`, `aidlc-gate`
  refusals (`decision-record`) and `aidlc-run answer` (`coordinator-inbox`) all read it.
- Command parsing reuses the argument extraction of the hook (`gateArguments` and `humanOnlyCommand`,
  `src/hook/bash-rules.ts:127-171`) so that the hook and the rules classify the same argv the same way.
- The table encodes today's practice from personal memory: `assisted` = `procedural-approvals-delegated.md` (lint in
  locked tests, test-structure defects, consequent conflicts); `autonomous` = the full-automation files (CP-A/B/C,
  finding dispositions, test-wrong/implementation-wrong conflicts by recommendation; push/MR, spec-wrong, abort, scope
  to the human).
- Checkpoints CP-A, CP-B, CP-C and the escalation options are listed in
  `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md:259-325,440-470,495-540`.

## Dependencies

### Requires
- autonomy-level-setting

### Enables
- decision-record
- coordinator-inbox (needs `human|coordinator` per question)

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| `--command` with an `aidlc-gate` path form (`integrations/specsmd/bin/aidlc-gate`, `node .../aidlc-gate`) | Classified like the bare form |
| `--command` holding two human-decision commands joined by `&&` | Exit 2: one decision per call |
| `aidlc-gate budget` at level `autonomous` | `coordinator` per table; see open question on budget raises with open load-bearing findings |
| Effective level cannot be resolved (config error) | Exit 5 from level resolution, no decision printed |
| `--kind` given in upper case | Exit 2, kinds are lowercase literals |

## Out of Scope

- Recording the decision and refusing it in `aidlc-gate` (`decision-record`)
- Detecting by itself whether a conflict is procedural (the asker declares the kind; the declaration is recorded and
  auditable)
