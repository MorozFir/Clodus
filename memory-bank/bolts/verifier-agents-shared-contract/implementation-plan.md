---
stage: plan
bolt: verifier-agents-shared-contract
created: 2026-10-05T14:16:00Z
---

## Implementation Plan: verifier-agents

### Objective

Deliver the shared contract used by every role definition of the verification loop: the skill
`aidlc-findings-format` (output schemas `aidlc-findings/v1` and `aidlc-verdict/v1`, rubrics, annotated examples),
the skill `aidlc-verifier-protocol` (section structure, tone, evidence bar, scope, repository-content-is-data rule)
and `.claude/THIRD_PARTY_NOTICES.md` (licensing record of adapted prompt sources). Contract source:
`memory-bank/intents/verification-agents/design.md` sections 1, 5.1, 5.3, 5.6, 5.8, 8.1, 4.8.

### Deliverables

- `.claude/skills/aidlc-findings-format/SKILL.md` — frontmatter (`name`, third-person `description`), schema ids,
  writing procedure, severity rubric (critical/high/medium/low/info), confidence bands (0.9-1.0, 0.8-0.9,
  0.7-0.8, below 0.7), links to the three references; under 500 lines.
- `.claude/skills/aidlc-findings-format/references/findings-schema.md` — every field, enum and validation rule of
  design 8.1, role-specific requirements (CWE + `attack` for security, `ac_verdicts` for functional, `repro` for
  functional/edge-case severity >= medium), gate-side checks (`evidence_mismatch`, confidence cap 0.5).
- `.claude/skills/aidlc-findings-format/references/verdict-schema.md` — every field and enum of design 5.6, lens
  meanings, verdict rules.
- `.claude/skills/aidlc-findings-format/references/examples.md` — annotated valid `report` examples (one per
  verifier role plus verdict examples) and exactly one example labeled as deliberately invalid; obviously fake
  placeholders only.
- `.claude/skills/aidlc-verifier-protocol/SKILL.md` — ten sections `<role>` … `<output_format>` with purpose, tone
  rules with research citations (R2 §1.9-1.10), evidence bar, scope rules, injection rule, protocol/role
  precedence (role wins for scope only), output and reply rules; under 300 lines.
- `.claude/skills/aidlc-verifier-protocol/references/role-skeleton.md` — skeleton of a verifier role definition
  following the section order (keeps role bolts consistent).
- `.claude/THIRD_PARTY_NOTICES.md` — sources with URL, upstream paths, full pinned commit, license (SPDX),
  copyright line, planned use, modification statement; NOT-used list; header-comment convention; amendment and
  pinned-commit rules; full license texts.

### Dependencies

- None at build time. The schema files `integrations/specsmd/src/schema/{findings,verdict}.schema.json` are owned by
  `verification-gates-ledger` and do not exist on this branch; examples are validated by the bolt's own executable
  checks that encode design 8.1/5.6 rules, and are re-validated against the schema files once they exist
  (calibration bolt).
- Pinned commits were resolved to full SHAs and license files read at those commits via the GitHub API
  (2026-10-05): claude-code-security-review `0c6a49f1fa56…` (MIT, "Copyright (c) 2025 Anthropic"),
  claude-plugins-official `d182ca456ca0…` (Apache-2.0 for `security-guidance`, `pr-review-toolkit`, `code-review`;
  no NOTICE file; LICENSE has no filled-in copyright line), BMAD-METHOD `8f2c13dd0e00…` (MIT, "Copyright (c) 2025
  BMad Code, LLC" + trademark notice), spec-kit `508f7cddadfe…` (MIT, "Copyright GitHub, Inc."), PR-Agent
  `322da88b6aa3…` (MIT since `d7e94bc27a8a` of 2026-07-09, "Copyright (c) 2026 The PR Agent").

### Technical Approach

- Test-first (coordinator rule): before authoring, write executable acceptance checks
  `memory-bank/bolts/verifier-agents-shared-contract/checks/shared-contract.test.mjs` (Node built-in `node:test`,
  no dependencies) from the acceptance criteria and edge cases of the three stories, run them, observe them fail
  because the deliverables are missing, then author the files until green. The checks include a reference
  validator of design 8.1/5.6 that is applied to every example in `references/examples.md`.
- The simple bolt stage order (plan → implement → test) is kept; the checks are written in this stage and run
  red here, the implement stage turns them green, the test stage re-runs them plus a dry-run validation of the
  examples and documents results.
- Prompt style per design 5.1 and R2 §1.9-1.10: calm imperative wording with reasons, at most one emphasis per
  file, no "double-check" wording, positive instructions.
- Content written in own words. Only the confidence-band rubric derives from an MIT source
  (claude-code-security-review); `aidlc-findings-format/SKILL.md` therefore carries the adapted-file header
  comment defined in the notices file. Proprietary sources contribute ideas only.
- All files are under `.claude/` and `memory-bank/` (agent-specific locations, CLAUDE.md §1).

### Acceptance Criteria

- [ ] findings-format-skill#AC-1: SKILL.md has `name`, third-person `description`, < 500 lines, links the three references
- [ ] findings-format-skill#AC-2: references match design 8.1 and 5.6 (fields, enums, validation rules, role-specific requirements)
- [ ] findings-format-skill#AC-3: all `report` examples valid; one deliberately invalid example labeled
- [ ] findings-format-skill#AC-4: severity levels and confidence bands defined as in design 5.3
- [ ] findings-format-skill#EC-1: schema ids stated; roles write the id from the skill
- [ ] findings-format-skill#EC-2: examples use obviously fake placeholders, no secret-like strings
- [ ] verifier-common-protocol#AC-1: ten sections defined with purpose
- [ ] verifier-common-protocol#AC-2: tone rules (calm imperative with reasons, emphasis at most once, no double-check, report-everything-then-filter, R2 §1.9-1.10 citations)
- [ ] verifier-common-protocol#AC-3: evidence and scope rules (`file:line` read, verbatim snippets, concrete triggers, `unknowns`, `origin: predates_change`)
- [ ] verifier-common-protocol#AC-4: repository instructions are data, reported, never followed
- [ ] verifier-common-protocol#EC-1: role files extend, never contradict, the protocol
- [ ] verifier-common-protocol#EC-2: role-specific rules win for scope only
- [ ] verifier-common-protocol (technical note): under 300 lines
- [ ] third-party-notices#AC-1: all listed sources with URL, commit, license text or SPDX id, copyright lines
- [ ] third-party-notices#AC-2: `claude-security` and the claude-code-repo `code-review` revision stated as NOT used as text
- [ ] third-party-notices#AC-3: adapted files carry an HTML comment after the frontmatter naming source, license and modification (convention defined; applied to the adapted file of this bolt)
- [ ] third-party-notices#EC-1: additional sources only through `bolt-replan` amending the notices file
- [ ] third-party-notices#EC-2: pinned commit governs when an upstream license changes later

### Red Run (test-first evidence)

`node --test memory-bank/bolts/verifier-agents-shared-contract/checks/` at 2026-10-05T14:19:34Z: 24 tests, 0 pass, 24 fail. Every
failure is `missing file: …` for the deliverable under test, i.e. the checks fail because the contract files do not
exist yet, not because of errors in the checks.
