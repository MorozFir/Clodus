---
stage: implement
bolt: verifier-agents-workers
created: 2026-10-05T17:00:07Z
---

## Implementation Walkthrough: verifier-agents

### Summary

Three role definitions were authored under `.claude/agents/`: the test author and the implementer (worker roles of
stages 2-3 and the fix loop) and the finding refuter (triage role of stage 4). All three are original text, follow
the tone rules of `aidlc-verifier-protocol`, and stay well below the 200-line limit (112, 102 and 137 lines). The
static acceptance checks pass (28 of 28); the three dry-run checks are run in the test stage.

### Structure Overview

Each file is YAML frontmatter followed by XML-tagged sections. The refuter is a review role and uses the ten
protocol sections in order (`<role>` … `<output_format>`), preloading `aidlc-verifier-protocol` and
`aidlc-findings-format` so that the evidence bar, repository-content rule and verdict schema are not restated. The
worker roles use sections named after their concerns (`<general_solution>`, `<locked_tests>`, `<conflicts>`,
`<standards>`, `<test_plan>`), because they have no findings, rubrics or examples of a review role.

### Completed Work

- [x] `.claude/agents/aidlc-test-author.md` - test author: two modes (`test-authoring`, `extending-tests`);
  assertions from expected behavior in criteria and findings, never from current code; table-driven and property
  tests; stubs only in `stub_files` with zero values or the sentinel error, missing stub file reported instead of
  created; `manual` criteria with reason; single `yaml aidlc-traceability` block with `extensions` (finding -> test
  ids, next lock epoch) and the "Extensions" section; passing repro reported as `not-reproduced`, never forced to
  fail; existing tests unchanged (additive lock); bilingual comments and no agent wording in tests.
- [x] `.claude/agents/aidlc-implementer.md` - implementer: general-solution block; reason why locked tests are
  read-only (criteria approved at CP-B, hook plus hash lock); conflict channel with the exact
  `aidlc-gate conflict` command and stop; out-of-scope behavior is a conflict; coding standards (bilingual comments,
  `%w` wrapping, typed errors with `cause`, no agent wording); `vc-03-implementation-notes.md` without code; reply
  lists remaining failures for the retry/escalation decision. No review vocabulary, no delegation or self-check
  instructions.
- [x] `.claude/agents/aidlc-finding-refuter.md` - refuter: one finding, one lens; start from refute; refutation and
  confirmation cite code; comments and expected defenses are not evidence; grounds mapping (validation or allowlist
  before the sink -> `sanitizer-present`, handled boundary -> `already-handled`); wrong-line handling at the symbol;
  `predates` against `base_commit`; `unverified` only when execution is the sole way to settle it; severity only
  lowered with `confirm`; only the given finding is read, never other reports, verdicts or the ledger; one-line
  reply with path, verdict and grounds.

### Key Decisions

- **Worker roles do not preload the protocol skill**: the protocol's evidence, scope and output rules apply to review
  roles only ("worker roles use these tone rules only"); preloading it would add review instructions the implementer
  must not see (design 4.6, R2 §6.4).
- **Refuter examples differ from the dry-run fixtures**: the `do_not_report` example uses a command-injection
  allowlist and the `unverified` example directory ordering, so the dry runs on a path-traversal guard and an absent
  dependency test generalization rather than recall of an example.
- **Wrong-line rule**: `evidence-wrong` is reserved for `refute` when the defect is absent at the symbol too; a
  defect present under other line numbers is judged on the merits with grounds `other` and corrected citations, which
  keeps the grounds/verdict pairing of `references/verdict-schema.md`.
- **Implementer does not commit**: commits stay with the orchestrator, which records the reviewed tree after the green
  gate.

### Deviations from Plan

None.

### Dependencies Added

None.

### Developer Notes

- The three files are planned as original text in `.claude/THIRD_PARTY_NOTICES.md` and carry no adapted-file header.
- The general-solution block is written in own words from the idea quoted in R2 §4.2 (design 5.7).
