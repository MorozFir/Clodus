---
stage: implement
bolt: verification-gates-ledger
created: 2026-10-05T21:43:00Z
---

## Implementation Walkthrough: verification-gates (ledger bolt)

### Summary

The findings ledger library of `aidlc-gate` was built as pure TypeScript modules plus three JSON Schemas. It validates
verifier reports and refuter verdicts, fingerprints and deduplicates findings, keeps a forward-only ledger, plans and
tallies refuter verdicts, and renders `review-findings.md` deterministically. Tests were written first against stubs and
observed failing with the not-implemented sentinel before the modules were implemented.

### Structure Overview

Modules are layered: `types` and `errors` at the bottom; `shape` (generic checker) and `canonical` (stable JSON) next;
`validate` and `fingerprint` build on them; `ledger` (state machine) uses both; `triage` and `render` use the ledger;
`ledger-file` is the only module that touches the file system. The CLI wiring is left to the loop-control bolt.

### Completed Work

- [x] `integrations/specsmd/src/schema/findings.schema.json` - structural contract of verifier reports, including role-dependent rules
- [x] `integrations/specsmd/src/schema/verdict.schema.json` - structural contract of refuter verdicts
- [x] `integrations/specsmd/src/schema/ledger.schema.json` - structural contract of `verification/findings.json`
- [x] `src/gate/ledger/types.ts` - types, enumerations and severity helpers shared by all modules
- [x] `src/gate/ledger/errors.ts` - typed errors for corrupt ledger (exit 1), forbidden transitions (exit 2), invalid input (exit 7)
- [x] `src/gate/ledger/shape.ts` - declarative checker with JSON-pointer issues, defaults and unknown-field dropping
- [x] `src/gate/ledger/canonical.ts` - canonical JSON with sorted keys
- [x] `src/gate/ledger/validate.ts` - report, verdict and ledger validation; byte-offset JSON parse errors; tree and criteria checks
- [x] `src/gate/ledger/fingerprint.ts` - normalization, fingerprint, id, group, dedup, baseline states
- [x] `src/gate/ledger/ledger.ts` - ingestion, regressions, suppression, fixed/accepted/not-reproduced transitions, load-bearing evaluation
- [x] `src/gate/ledger/triage.ts` - triage plan, majority tally with severity lowering, verdict file reader
- [x] `src/gate/ledger/render.ts` - deterministic Markdown rendering with escaping
- [x] `src/gate/ledger/ledger-file.ts` - atomic canonical persistence with typed errors for corrupt files
- [x] `src/gate/ledger/*.test.ts`, `test-helpers.ts`, `testdata/verification-gates-ledger/**` - see test walkthrough

### Key Decisions

- **Two validation layers**: the structural layer equals the published JSON Schema (agreement-tested); the context layer needs the bolt (criteria) or the reviewed tree (file, lines, snippet).
- **Pure functions with explicit clock**: every ledger operation returns a new ledger and takes `now`, so output is reproducible.
- **Hand-written checker, no schema library**: design D6; a JSON Schema subset evaluator exists only in test helpers.
- **Lens order follows design 5.6** (reachability, impact, defenses), not alphabetical order.
- **Panel severity lowering uses the smallest lowering among confirming verdicts**, so a single over-eager verdict cannot lower severity alone.
- **Tied or evidence-free verdicts keep a finding unverified**; critical ones additionally set `needs_decision`.

### Deviations from Plan

None. The decisions listed in the plan under "Decisions on points the design leaves open" were implemented as written.

### Dependencies Added

- [x] none (Node built-ins and `src/shared/{hash,errors,exit-codes,fs-atomic}` only)

### Developer Notes

- An unverified finding (tie or only-execution-can-settle verdict) is not load-bearing, so the fix loop does not write a repro test for it; the design mentions the repro settling it, the story defines the tie rule as implemented. The loop-control bolt may want to surface such findings at the checkpoint.
- `markFixed` requires every reporter role to have run successfully in the latest round; a role that did not run cannot prove absence.
- A finding re-reported after ACCEPTED is left unchanged and not recorded in `suppressed`.
- Hard exclusion rules are supplied by the caller (loop-control reads them from `memory-bank/verification.yaml`).
