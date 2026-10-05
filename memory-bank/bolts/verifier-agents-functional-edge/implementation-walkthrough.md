---
stage: implement
bolt: verifier-agents-functional-edge
created: 2026-10-05T21:43:01Z
---

## Implementation Walkthrough: verifier-agents

### Summary

Two read-only review role definitions and one role skill were authored: `aidlc-functional-verifier` checks the
bolt's criteria, standards and test oracles; `aidlc-edge-case-auditor` traces unhandled paths in changed code; the
skill `aidlc-edge-case-taxonomy` holds the classes, patterns, property templates and the do-not-report list the
auditor applies. The 26 static acceptance checks written in the plan stage pass; the 11 dry-run checks run in the test
stage.

### Structure Overview

Both role files follow the protocol skeleton: frontmatter, adapted-file header, then the ten XML-tagged sections in
protocol order. Each role keeps only its own scope, method, reporting rules, rubric examples and output details; the
shared rules stay in `aidlc-verifier-protocol` and the format in `aidlc-findings-format`. Checklists of the
auditor live in the taxonomy skill, which the role preloads and references by file.

### Completed Work

- [x] `.claude/agents/aidlc-functional-verifier.md` - functional review role: traceability-first method of design
  5.4 with the claims check last, verdict and finding rules for unmet, manual and ambiguous criteria, weak oracles and
  quotable standards rules (161 lines).
- [x] `.claude/agents/aidlc-edge-case-auditor.md` - edge-case review role: path enumeration, boundary classes,
  call-site contracts, silent failures, error wrapping, deletion check and property proposals of design 5.5; findings
  with trigger, impact, guard snippet and repro sketch (149 lines).
- [x] `.claude/skills/aidlc-edge-case-taxonomy/SKILL.md` - usage procedure, language rule, security
  cross-reference, category names per class, reference index.
- [x] `.claude/skills/aidlc-edge-case-taxonomy/references/boundary-classes.md` - eleven boundary classes with
  triggers and Go and TS examples.
- [x] `.claude/skills/aidlc-edge-case-taxonomy/references/silent-failures.md` - eight error-loss patterns with
  hidden error types and the project rules they break.
- [x] `.claude/skills/aidlc-edge-case-taxonomy/references/property-templates.md` - five property templates in
  "For any ..., ... SHALL ..." form with Go and TS sketches.
- [x] `.claude/skills/aidlc-edge-case-taxonomy/references/do-not-report.md` - non-findings of the role and where
  each belongs instead.

### Key Decisions

- **Tool line from the role skeleton**: the security role is authored in parallel and not on this branch; both roles
  use the skeleton's `tools: Read, Grep, Glob, Bash, Write`, and the check compares with the security file whenever
  it exists.
- **Guard snippet location**: `aidlc-findings/v1` has no guard field, so the guard snippet is the note of a
  `missing-guard` evidence entry; no schema change is needed.
- **Skill fallback line**: each role says to read `.claude/skills/<name>/SKILL.md` when the preloaded skill text is
  absent, so the role also works when run as the session role rather than as a spawned subagent.
- **Examples kept apart from fixtures**: rubric and `<examples>` cases use other domains than the dry-run fixtures,
  so the dry run measures the method, not recall of an example.
- **Headers per adapted file**: role files name all sources of their notices row; in the skill, only the three
  references that adapt text carry headers (boundary classes: BMAD; silent failures and do-not-report:
  claude-plugins-official). `SKILL.md` and `property-templates.md` are original text.

### Deviations from Plan

None. The plan's deliverables, method orders and header sources are implemented as listed.

### Dependencies Added

None.

### Developer Notes

- The "Adapted files" table of `.claude/THIRD_PARTY_NOTICES.md` still marks the three rows `planned`; the file is
  owned by `verifier-agents-shared-contract`, so switching them to `adapted` is left to its owner (sources and
  commits already match).
- Category names in the taxonomy (`unhandled-empty`, `off-by-one`, ...) are part of the finding fingerprint; renaming
  one later changes finding ids across rounds.
