---
stage: implement
bolt: instructions-docs-guide-3bf017c1
created: 2026-12-16T10:10:00Z
---

## Implementation Walkthrough: instructions-docs

### Summary

The inception and construction instructions now require the developer's verifier selection for every
`tdd-verified-construction-bolt`, and the bilingual docs describe that selection and the two guard rules of bolt
`autonomous-guard-hardening-3bf017c1`. The instruction change reached `.specsmd/` as one recorded patch; the tdd-verified
bolt type was edited as an overlay.

### Structure Overview

- The four instructed files are patch targets of `verifier-selection-instructions`, recorded in
  `third_party/specsmd/UPSTREAM.yaml` after the earlier patches; `aidlc-sync verify` reports the chain green.
- The bolt type is an overlay file, so it was edited in place and is not part of the patch chain.
- Each changed doc has an English and a Russian file with the same sections, table rows, code fences and link targets.

### Completed Work

- [x] `.specsmd/aidlc/skills/inception/bolt-plan.md` - step 7.1 question per tdd-verified bolt, `verification:` block in
  the step 7 template, two checklist items in step 9, a verifier-roles field in the Bolt Plan summary
- [x] `.specsmd/aidlc/skills/inception/review.md` - the selected roles and selector in the Checkpoint 3 summary, the
  selection read as a gap when missing or invalid
- [x] `.specsmd/aidlc/agents/inception-agent.md` - "Verifier Selection": asked at every level, coordinator and workers
  never fill the keys
- [x] `.specsmd/aidlc/agents/construction-agent.md` - the same question for a bolt added or split during construction,
  before `aidlc-run start`
- [x] `third_party/specsmd/patches/verifier-selection-instructions.patch` and `third_party/specsmd/UPSTREAM.yaml` - the
  four targets, `upstreamable: false`, base and result hashes
- [x] `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md` - success metric, overview,
  `verification:` example, rewritten "Verifier roles" section (reserved values, `init` refusal, no fallback)
- [x] `docs/en/verification/registry.md`, `docs/ru/verification/registry.md` - `default_roles` as the suggestion only,
  the selection keys and `roles_selected_by`, reserved values, `init` refusal, `status` selector, older snapshots
- [x] `docs/en/git/hooks.md`, `docs/ru/git/hooks.md` - expanded push-mr words in `human-only`, the `autonomy-level` rule
  with `! aidlc-run autonomy set`, the limits sentence, troubleshooting rows
- [x] `docs/en/guards.md`, `docs/ru/guards.md` - an index row for the hardened guards, two accepted-limit bullets

### Key Decisions

- **Step 7.1, not a renumber**: the verifier-selection question is a subsection of step 7, so steps 8-10 keep their
  numbers and the references of `bolt-replan.md` stay valid.
- **Guard text follows the code**: the expanded-word denial is the `human-only` rule with the message `publishes to the
  remote and only the developer runs it; ask the developer to run it: ! <command>`; the level write denial ends `only the
  developer changes the autonomy level, from the terminal: ! aidlc-run autonomy set ...`.
- **Named limits**: script files, write targets held in variables and global options in front of the `aidlc-git` command
  path are documented as limits of the two rules, matching the peer bolt's "Not covered" list.

### Deviations from Plan

None

### Dependencies Added

None

### Developer Notes

- `memory-bank/verification.yaml` still carries a comment that presents `default_roles` as the selection of a bolt
  without `verification.roles`. The file is outside `owned_paths` and the comment contradicts FR-10/AC-2; it is reported
  to the coordinator instead of edited. The docs and instructions state that `default_roles` is a suggestion only.
- `aidlc-gate init` refuses the bolt before the peer bolt `verifier-selection-gate-3bf017c1` lands; the docs describe
  the target behaviour of FR-10.
