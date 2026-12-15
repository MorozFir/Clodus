---
stage: implement
bolt: delivery-docs-guide-3bf017c1
created: 2026-12-15T17:31:07Z
---

## Implementation Walkthrough: delivery-docs

### Summary

Bilingual documentation and instruction updates for autonomous delivery of a finished intent: the construction agent
definition, `CLAUDE.md`, the autonomy settings comment, both READMEs and the English and Russian guides now describe
push, MR/PR creation and merge by the developer or by the main session of an intent at level `autonomous` through
`aidlc-git publish` and `aidlc-git pr merge`, while release, hotfix, raw Git tools, role runs and targets in `main` stay
with the developer. The new `pr merge` command, the `require_ci` and `ci_wait_ms` keys, the updated `human-only` rule and
the `push-mr` decision kind are documented from the requirements and the sibling plans.

### Structure Overview

The English pages keep their existing section layout and the Russian pages mirror every heading, table row, list item and
code block. The command reference gains section 3.12 for `pr merge` and shifts the later section numbers by one; the Git
workflow guide renames section 6.8 to delivery, release and hotfix; the execution guide gains section 4.4 with the two
delivery branches. The updated construction agent definition and its single reference in `bolt-start` are recorded as
one new vendored patch entry.

### Completed Work

- [x] `CLAUDE.md` - section 3 states that push, MR/PR creation and merge into the target branch are done by the developer
  or the main session at `autonomous` through `aidlc-git publish` / `aidlc-git pr merge`, with release, hotfix and targets
  in `main` human-only.
- [x] `memory-bank/autonomy.yaml` - English and Russian comments list push, MR/PR creation and merge of an intent as
  delegated at `autonomous` for the two allowed commands and release/hotfix and `main` as human-only; schema, level and
  formatting are unchanged.
- [x] `.specsmd/aidlc/agents/construction-agent.md` - coordinator loop decisions bullet, new loop step 10, single-bolt
  note and a new "Intent delivery" section with the `autonomous` and below-`autonomous` branches, allowed target,
  stop-with-report and no-retry rules.
- [x] `.specsmd/aidlc/skills/construction/bolt-start.md` - the unconditional human-only sentence replaced with the same
  qualified rule and a reference to "Intent delivery".
- [x] `third_party/specsmd/patches/autonomous-delivery.patch`, `third_party/specsmd/UPSTREAM.yaml` - new recorded patch
  covering both vendored construction files with base and result hashes; `aidlc-sync verify` reports drift `0`.
- [x] `README.md`, `README.ru.md` - Git workflow paragraph describes developer or autonomous main-session delivery through
  both commands, human-only release/hotfix/`main` and the CI gate keys.
- [x] `docs/en/git/workflow.md`, `docs/ru/git/workflow.md` - rule table row, lifecycle step 9 and new step 10, `pr`
  bolt-integration wording, section 6.8 with autonomous delivery rules, failure behavior, `publish` re-run and failure
  report, the ordered `pr merge` preconditions, merge calls and forbidden flags.
- [x] `docs/en/git/cli.md`, `docs/ru/git/cli.md` - exit code `1` row, command table row, updated `publish` section with
  re-run, failure report, autonomous exception and worker-role refusal, new section 3.12 `pr merge`, renumbered sections
  3.13 to 3.16.
- [x] `docs/en/git/hooks.md`, `docs/ru/git/hooks.md` - `human-only` row, conditions and limits of delegated delivery,
  `decide-allowed --kind push-mr --command` parity, troubleshooting row and related documents.
- [x] `docs/en/git/configuration.md`, `docs/ru/git/configuration.md` - `pr_tool` open and merge shapes, `merge_request`
  description, `require_ci` and `ci_wait_ms` rows with type, default and effect, validation wording.
- [x] `docs/en/execution/human-interface.md`, `docs/ru/execution/human-interface.md` - `push-mr` meaning, autonomy matrix
  cell, delegation limits and allowed targets, `--command` parity, worker-role refusal exit `3`, accepted limit of the
  shared main-session and developer identity, troubleshooting row.
- [x] `docs/en/execution/guide.md`, `docs/ru/execution/guide.md` - new section 4.4 with both delivery branches and the
  failure stop rule; the end-to-end example refers to it.
- [x] `docs/en/guards.md`, `docs/ru/guards.md` - guard index row for autonomous delivery and the accepted-limit bullet on
  shared identity and hook enforcement.
- [x] `memory-bank/bolts/delivery-docs-guide-3bf017c1/bolt.md` - added the `bolt-start` skill path to `owned_paths`.

### Key Decisions

- **Contract from the requirements and sibling plans**: `pr merge` behavior, exit codes, failure report lines, CI state
  mapping, hook delegation conditions and the `push-mr` parity rule follow the stories, requirements FR-1 to FR-8 and the
  plans of sibling bolts `publish-merge-command-3bf017c1` and `autonomous-guard-rules-3bf017c1`; unspecified internal
  result field names of `pr merge` are described by meaning (preconditions with state, MR/PR URL, merge commit) rather
  than guessed.
- **Bilingual parity**: the Russian pages mirror the English structure and code blocks, with the same section numbers and
  table row counts; existing translated code-block comments and headings are left as they were.
- **Vendored patch**: the upstream-named construction files are changed only through the recorded patch
  `autonomous-delivery` in `UPSTREAM.yaml`; the pristine upstream copy is untouched and drift stays `0`.
- **Earlier `pr prepare` references**: the publish section keeps the existing preconditions and adds the re-run behavior
  and failure report without changing the described command sequence.

### Deviations from Plan

- The plan said the skill `bolt-start` is not changed. Its line 231 stated unconditionally that push and MR/PR stay human
  at every level, contradicting the new rule. The scope decision is a human decision: the developer approved the same
  outcome (`.specsmd/aidlc/skills/construction/bolt-start.md` in `owned_paths`, commit `610530e1` on the topic branch).
  The sentence was updated to the qualified rule in the same `autonomous-delivery` patch, and
  `.specsmd/aidlc/skills/construction/bolt-start.md` was added to `owned_paths` of `bolt.md`.

### Dependencies Added

- [x] None

### Developer Notes

- `memory-bank/git.yaml` is outside the ownership of this bolt and keeps its current keys; the new `require_ci` and
  `ci_wait_ms` keys are documented with their defaults (`true`, `1800000`) and their project effect. The sibling
  `publish-merge-command-3bf017c1` bolt owns the command implementation and project setting.
- Validation is documentation-only: Stage 3 adds Node checks for mirror parity, link resolution, required content,
  forbidden old wording, the construction delivery instructions, patch manifest consistency and `aidlc-sync verify`
  under `memory-bank/bolts/delivery-docs-guide-3bf017c1/checks/`.
