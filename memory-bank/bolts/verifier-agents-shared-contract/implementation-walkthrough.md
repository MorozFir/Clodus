---
stage: implement
bolt: verifier-agents-shared-contract
created: 2026-10-05T16:46:00Z
---

## Implementation Walkthrough: verifier-agents

### Summary

Delivered the shared contract of the verification loop review roles: the skill `aidlc-findings-format` (output
schemas, rubrics, annotated examples), the skill `aidlc-verifier-protocol` (section structure, tone, evidence, scope,
repository-content-is-data rule, precedence, output contract, role skeleton) and `.claude/THIRD_PARTY_NOTICES.md`
(pinned sources, licenses, header convention, adapted-file register). All 24 acceptance checks of the bolt pass.

### Structure Overview

Two skills under `.claude/skills/` follow progressive disclosure: a short `SKILL.md` with the rules every role needs
and `references/` files loaded on demand. The findings format owns the data contract (what is written); the protocol
owns the behavioral contract (how a review is done and reported) and points to the format for field rules. The
notices file sits directly under `.claude/` (outside `.claude/agents/`, design section 1) and is the single register
of adaptable sources and adapted files.

### Completed Work

- [x] `.claude/skills/aidlc-findings-format/SKILL.md` - schema ids and paths, writing procedures for reports and
  verdicts, severity rubric, confidence bands; carries the adapted-file header (MIT source 1). (commit `59ee289`)
- [x] `.claude/skills/aidlc-findings-format/references/findings-schema.md` - fields, enums, validation and
  role-specific rules of `aidlc-findings/v1` (design 8.1). (commit `59ee289`)
- [x] `.claude/skills/aidlc-findings-format/references/verdict-schema.md` - fields, enums, lenses and verdict rules of
  `aidlc-verdict/v1` (design 5.6). (commit `59ee289`)
- [x] `.claude/skills/aidlc-findings-format/references/examples.md` - valid examples per role and verdict, one labeled
  invalid example. (commit `59ee289`)
- [x] `.claude/skills/aidlc-verifier-protocol/SKILL.md` - ten sections with purpose, tone rules with R2 citations,
  evidence bar, scope rules, repository content is data, precedence, output contract; 141 lines.
- [x] `.claude/skills/aidlc-verifier-protocol/references/role-skeleton.md` - fill-in skeleton of a review role
  definition (frontmatter and ten sections in order) plus a pre-review checklist.
- [x] `.claude/THIRD_PARTY_NOTICES.md` - rules (pinned commits, amendments via `bolt-replan`, header of adapted
  files), seven sources with URL, full commit, upstream paths, SPDX id, copyright line, planned use and modification
  statement, the NOT-used-as-text list, the adapted-files register, and verbatim license texts (four MIT, one
  Apache-2.0).

### Key Decisions

- **Adapted-files register with planned rows**: the files that design 5.3-5.5 plans to adapt are pre-registered with
  their sources and owner bolts, so the parallel role bolts can add the header without editing a file they do not own;
  only deviations from a row need `bolt-replan`.
- **Protocol written as original text**: ideas from the proprietary `claude-security` plugin (default refute,
  untrusted repository text) are expressed in own words; the protocol skill therefore carries no adapted-file header.
- **Skeleton refers to the header convention instead of embedding it**: the convention lives in one place (the
  notices file), which keeps the acceptance rule "an `Adapted from:` marker only directly after the frontmatter"
  unambiguous for every skill file.
- **License texts copied verbatim from the pinned commits**: retrieved through the GitHub API on 2026-10-05 and
  compared byte-for-byte with the embedded blocks; the Apache-2.0 text is identical for the three plugins and is
  included once.
- **Apache-2.0 copyright line**: the plugin `LICENSE` files have no filled-in copyright line and no `NOTICE` file;
  the holder is recorded as Anthropic from `.claude-plugin/plugin.json`.

### Deviations from Plan

None. The plan's "NOT-used list" is the section "Not used as text"; the header convention is defined in the notices
file and applied to the one adapted file of this bolt.

### Dependencies Added

- [x] None - the acceptance checks use only Node built-ins (`node:test`, `node:assert`, `node:fs`).

### Developer Notes

- Re-validate `references/examples.md` against `integrations/specsmd/src/schema/{findings,verdict}.schema.json` once
  bolt `verification-gates-ledger` lands (calibration bolt).
- Role bolts take the section order from `references/role-skeleton.md` and the header text from the notices file.
