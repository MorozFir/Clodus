---
stage: implement
bolt: verification-docs-loop
created: 2026-10-06T15:44:49Z
---

## Implementation Walkthrough: verification-docs

### Summary

Eight documents were written after the acceptance checks of `checks/docs.test.mjs` were committed and observed failing
(82 of 88 failed on missing files and the README stub). The guides describe the built tools of this branch; facts were
taken from `--help` of the built CLIs, the TypeScript sources, `.claude/settings.json`, `memory-bank/verification.yaml`,
the bolt type file and the role definition files. Points where the implementation differs from design.md are
documented as implemented and listed in `design-deviations.md`.

### Structure Overview

- `docs/{en,ru}/verification/loop.md`: purpose, components, type selection, stages, loop phases (state diagram),
  red gate, test lock and tamper detection, green gate, verify round, findings ledger (state diagram), termination
  table, checkpoints and escalation, runtime artifacts, end-to-end example (scenario `fix-converges`), operational
  notes, related documents.
- `docs/{en,ru}/verification/roles.md`: overview table of the six roles, shared review protocol and hook enforcement,
  one section per role (responsibility, inputs, outputs, tool restrictions, output schema), output formats with every
  schema field and enum, severity and confidence, knowledge files, calibration (`pending`).
- `docs/{en,ru}/verification/configuration.md`: files, every config key with default, profile and command keys, bolt
  overrides, `aidlc-gate` invocation, commands table with options, phases and effect, exit codes, hook wiring and
  rules, failure policy, troubleshooting table.
- `README.md`, `README.ru.md`: purpose, layout, quick start, links to the five pages of the intent, contribution rules.

### Completed Work

- [x] `docs/en/verification/loop.md`, `docs/ru/verification/loop.md` - verified construction loop guide
- [x] `docs/en/verification/roles.md`, `docs/ru/verification/roles.md` - roles reference
- [x] `docs/en/verification/configuration.md`, `docs/ru/verification/configuration.md` - configuration reference
- [x] `README.md` (stub replaced), `README.ru.md` (new) - project overview and documentation entry points
- [x] `memory-bank/bolts/verification-docs-loop/design-deviations.md` - bolt-replan note for the owner of design.md

### Key Decisions

- **Wording**: "verifier role", "worker role", "role run", "role definition file", "knowledge file"; `.claude/` paths,
  hook event names and event fields (`SubagentStop`, `agent_type`, `$CLAUDE_PROJECT_DIR`) appear only as literal
  configuration in code spans (decision 6). The frontmatter field that selects the execution profile is described
  without its values.
- **Implementation over design**: `decide` sets `extending-tests` itself, so the example and the phase table do not
  use `phase --set extending-tests`; repro-required findings are part of the termination table.
- **Calibration**: the calibration bolt is not merged; `roles.md` names `memory-bank/verification-calibration/`,
  `runbook.md`, the metrics and the thresholds of decision 9 and states the results as `pending` (story edge case).
- **Example consistency**: the end-to-end example uses the command order of `test/e2e/harness.ts` (`toLocked`,
  `toImplementing`, `triage`, `fixCycle`, `approveReport`) and the expected outcomes of `fix-converges.test.ts`
  (`fix` with exit 3, epoch 2 extension, FIXED in round 2, `clean` with exit 0, `complete-check` 0).
- **Quoted messages**: deny and error messages are copied verbatim from `src/hook/*.ts`, `bin/aidlc-*` and the gate.

### Deviations from Plan

- The check that every `aidlc-gate` invocation uses known commands counted the quoted deny message
  "managed by aidlc-gate; change it only through aidlc-gate commands" as an invocation of a command `commands`. The
  parser of the check was corrected to recognize an invocation only at the start of a code line or span, after a path
  separator or after an environment assignment; the rule itself (unknown command or flag fails) is unchanged.
- The forbidden-wording check found an unquoted hook entry name in a heading of `configuration.md`; the heading was
  changed to code spans.

### Dependencies Added

- [x] none

### Developer Notes

- `README.md` links `docs/en/...`, `README.ru.md` links `docs/ru/...`; every guide links the README of its language.
- Two lines in `loop.md` exceed 120 characters because a single command in a code span cannot be wrapped.
