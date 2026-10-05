---
stage: implement
bolt: verified-bolt-type-definition
created: 2026-10-05T14:23:46Z
---

## Implementation Walkthrough: verified-bolt-type

### Summary

The overlay bolt type `tdd-verified-construction-bolt` was written in the upstream bolt type format with five
stages (Plan, Test, Implement, Verify, Report), the internal verify/fix loop, the termination table and the escalation
options of design 4.7-4.8. Four stage templates and one bolt type selection rule in `CLAUDE.md` complete the bolt.
Executable acceptance checks were written and observed failing before any of these files existed.

### Structure Overview

The type file mirrors the section order of the upstream types (output rules, success metrics, failure modes, stage
sequence, metadata, overview, stages, state tracking, context loading, usage) and adds sections the loop needs:
principles, loop phases with hook-enforced write rules, resume procedure, configuration summary and known
limitations. Stage 4 keeps the loop internal through `####` subsections (load-bearing definition, termination,
escalation options), so the upstream heading parser still sees exactly five stages. Templates live in the type's
folder, named `vc-0N-*-template.md` after the `ddd-0N-*` convention.

### Completed Work

- [x] `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md` - bolt type definition read
  by `bolt-start`: stages, activities, artifacts with template paths, constraints, completion criteria, CP-A/CP-B/CP-C
  human checkpoints and automatic validation for stages 3-4; gate commands and role names as in design 7.1 and 5.2.
- [x] `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt/vc-01-plan-template.md` - plan
  skeleton: verbatim criteria with `#AC-n`/`#EC-n` refs (`none` for stories without edge cases), scope globs,
  `stub_files`, planned traceability, properties, security surface, loop overrides, optional domain model.
- [x] `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt/vc-02-test-plan-template.md` -
  test plan with the single `yaml aidlc-traceability` block in the shape of design 4.5 (flat criteria map), properties,
  manual criteria and the Extensions section for fix-loop tests.
- [x] `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt/vc-03-implementation-notes-template.md` -
  files changed, decisions, deviations, conflicts raised, green gate reference; no code.
- [x] `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt/vc-04-verification-report-template.md` -
  summary, rounds table, gate results, findings by status, lock epochs and amendments, residual risks, manual
  criteria, CP-C options.
- [x] `CLAUDE.md` - section 7 with the single bolt type selection rule.
- [x] `memory-bank/bolts/verified-bolt-type-definition/checks/definition.test.cjs` - 29 acceptance checks on Node
  `node:test` (no dependencies; uses `js-yaml` for one check when resolvable, otherwise that check is skipped and the
  shape check still covers the contract).

### Key Decisions

- **Test-first despite the simple bolt type**: the upstream `simple-construction-bolt` orders Implement before Test;
  the checks were written in this stage before the artifacts (red run: 26 of 29 failing on missing files and the
  missing `CLAUDE.md` rule; the 3 passing checks are invariant guards: no existing bolt switched, no upstream file
  patched, only owned paths changed).
- **Checks derive the contract from design.md**: the allowed `aidlc-gate` commands and flags are parsed from design 7.1,
  role names from design 5.2 and the traceability block shape from design 4.5, so a drift between the type file and the
  design fails the checks instead of being copied.
- **Calm wording**: no capitalised prohibitions or stacked markers; each rule carries its reason ("because ..."), and
  must-never rules are stated as facts enforced by `aidlc-hook pre-tool-use` and `verification/test-lock.json`
  (design 4.1 item 8, R2 §1.9-1.10). Upstream status indicators (✅ ⏳ [ ] 🚫) and the numbered option format are kept.
- **Selection stays data-only (Q7)**: no upstream list is patched; the Overview documents `type` in `bolt.md`,
  `default_bolt_type` in `unit-brief.md` and the `verification:` frontmatter override; the dashboard fallback is listed
  under Known Limitations.
- **One physical line for the `CLAUDE.md` rule**: design 4.10 item 3 asks for one line; the line is longer than the
  surrounding wrapped text so that it stays a single rule.
- **Stage 4 artifacts have no template**: they are written by the gate (`aidlc-gate render`, ledger, round files); the
  stage states this explicitly.

### Deviations from Plan

None in deliverables. Process deviation: the upstream simple bolt order (implement, then test) was combined with the
mandatory test-first rule by authoring the checks at the start of this stage.

### Dependencies Added

None. The checks use Node built-ins; `js-yaml` is used only if already resolvable.

### Developer Notes

- Run the checks from the repository root: `node --test memory-bank/bolts/verified-bolt-type-definition/checks/`.
  The ownership checks compare with `feature/add-verefication-agents` (override with `BASE_REF`).
- Control mutations (complete-check after bolt-complete, an added `CRITICAL` marker, an unknown gate flag, a changed
  traceability key, a removed termination row) each made the checks fail; restoring the files made them pass.
