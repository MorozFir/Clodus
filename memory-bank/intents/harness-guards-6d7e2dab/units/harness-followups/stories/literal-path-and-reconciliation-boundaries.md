---
id: literal-path-and-reconciliation-boundaries
unit: harness-followups
intent: harness-guards-6d7e2dab
status: complete
priority: must
created: 2026-11-07T16:48:10.000Z
assigned_bolt: harness-followups-boundary-fixes-6d7e2dab
implemented: true
---

# Story: literal-path-and-reconciliation-boundaries

## Purpose

Preserve literal path identity and local data confidentiality while providing generated evidence for suite and finish invariants.

## Acceptance Criteria

- [ ] **AC-1**: Git NUL-delimited ignored paths retain every character, including leading whitespace in the first record. A committed trust entry for `cache/input.json` never trusts ` cache/input.json`; a public finish regression refuses with no suite invocation or passing result. Preserve contextual Git-command errors and existing non-NUL consumers. Finding f-9d4f79c6bcb2.
- [ ] **AC-2**: A reconciliation record or ancestor that is a symlink or escapes the allowed root is refused without reading or disclosing outside contents. A planted outside sentinel never appears in stdout/stderr, and no terminal is created or dispatched. Existing genuine records retain bounded actionable reconciliation metadata; arbitrary file contents are not diagnostics. Cover relevant filesystem boundaries and retain the no-blind-retry guarantee. Finding f-a56b2662215e.
- [ ] **AC-3**: Bounded generated tests cover recovered evidence commit/status identity and tracked content/trust/index-flag combinations, with explicit traceability properties. Cleanup requires passed evidence for the exact resulting commit or a newly passing run for that commit, apart from explicit human skip which stays skipped. Trusted ignored prefixes never exempt tracked modifications, including skip-worktree/assume-unchanged. Retain existing finite matrices and thresholds. Finding f-4da85bd9af98.

## Verification

Separate test author supplies failing repros for both concrete defects before implementation; new properties observe public outcomes without artificial red failures when existing behavior already passes. Use only hermetic temporary repositories and outside sentinel files created for the tests; never real credentials. Preserve the predecessor ledger, verdicts and gate evidence.
