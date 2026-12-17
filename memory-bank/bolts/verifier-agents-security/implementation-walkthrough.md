---
stage: implement
bolt: verifier-agents-security
created: 2026-10-05T16:59:28Z
---

## Implementation Walkthrough: verifier-agents

### Summary

Delivered the security review role of the verification loop: `.claude/agents/aidlc-security-verifier.md` and the
skill `.claude/skills/aidlc-security-checklist/` with four references. After authoring, 18 of 23 acceptance checks
pass; the remaining 5 need the dry-run records produced in the test stage.

### Structure Overview

The role definition (159 lines) follows the ten sections of `aidlc-verifier-protocol` and keeps only the method,
reporting fields, rubric examples and examples specific to security. Everything that is a list (entry points, sinks,
categories, CWE ids, exclusions, precedents, high-miss patterns) lives in the skill and is referenced by file from the
method steps, so it can be tuned per project without touching the role.

### Completed Work

- [x] `.claude/agents/aidlc-security-verifier.md` - frontmatter per design 5.2; adapted-file header (sources 1, 2);
  method: previous findings, coverage forcing, entry points and sinks, cross-file tracing with follow returns, guard
  parity, parser differentials, high-miss patterns, project categories, assessment; reporting rules (one CWE,
  `attack`, source/sink/missing-guard evidence, scenario, `prompt-injection` for planted instructions, origin rule);
  rubric examples; one `report` and two `do_not_report` examples. (commit `6fbbb7b`)
- [x] `.claude/skills/aidlc-security-checklist/SKILL.md` - when to read each reference, order of precedents and
  exclusions, tuning rules; original text, no header. (commit `6fbbb7b`)
- [x] `references/checklist.md` - entry points and sinks of Clodus, 26 categories with CWE ids, the security pattern
  each enforces, checks; pattern-to-category index; CWE selection rule. (commit `6fbbb7b`)
- [x] `references/exclusions.md` - 17 exclusions (MIT list without the system-prompt item) with a "still report"
  column for Clodus and a `mirrored` column; mapping to `dos-volume` of design 4.15; removed-exclusion section.
  (commit `6fbbb7b`)
- [x] `references/precedents.md` - application order, 11 general precedents, append procedure and empty project
  precedent table. (commit `6fbbb7b`)
- [x] `references/high-miss-patterns.md` - 13 patterns from security-guidance stage 1 with categories and Clodus
  examples. (commit `6fbbb7b`)

### Key Decisions

- **Exclusions are scope rules, not confidence filters.** The protocol requires reporting everything believed real;
  the protocol also lets role rules win for scope. Exclusions are therefore framed as "not a security defect in this
  project", and uncertain cases are reported with the candidate exclusion named in `impact`.
- **"Still report" column per exclusion.** Several upstream exclusions conflict with Clodus categories (documentation
  files that are loaded as instructions, environment trust vs repository config, audit logs, log spoofing vs secrets
  in logs). Each row states the Clodus exception and the category to use, instead of dropping the exclusion.
- **Two rows mirrored by one gate entry.** `dos-volume` in design 4.15 matches `^(dos|rate-limit)`, which covers the
  upstream DoS and rate-limit exclusions; both rows are marked `yes` and the mirrored section maps them to the one
  entry. The role is told never to start a real finding's category with these prefixes (`resource-cap-bypass`).
- **CWE-1427 for planted instructions.** Instruction-like text aimed at reviewers or tools is reported as
  `prompt-injection` / CWE-1427 at the line of the text, and the protected code is reviewed as if the text were
  absent.
- **Precedents append-only, written by the main session.** Review roles stay read-only; precedents are appended after
  a human decision with date, finding id, category, scope, reason and approver; superseding is a new row.
- **Notices file untouched.** Only sources 1 and 2 are adapted, as pre-registered in `.claude/THIRD_PARTY_NOTICES.md`
  ("Adapted files" rows with status `planned`), so no amendment is required. `SKILL.md` is original text and carries
  no header.

### Deviations from Plan

- Acceptance check refinements during implementation (no criterion weakened): table separator rows were matched as
  data rows by the row filters; the follow-returns check allowed no line break, so the method now names the technique
  "follow returns" verbatim; the mirrored check now allows one `verification.yaml` entry to cover several rows (the
  design entry `dos-volume` covers both DoS and rate-limit) and still requires every `yes` row to be covered by a
  design entry.

### Dependencies Added

- [x] None.

### Developer Notes

- The status of the two "Adapted files" rows in `.claude/THIRD_PARTY_NOTICES.md` is still `planned`; switching them to
  `adapted` belongs to the owner of that file (bolt `verifier-agents-shared-contract`, or a later docs bolt).
- `memory-bank/verification.yaml` (bolt `verified-bolt-type-wiring`) must keep the `dos-volume` regex in sync with
  the `mirrored` column of `references/exclusions.md`.
