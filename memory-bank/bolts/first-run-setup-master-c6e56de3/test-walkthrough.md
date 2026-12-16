---
stage: test
bolt: first-run-setup-master-c6e56de3
created: 2026-12-16T22:00:00Z
---

## Test Walkthrough: first-run-setup

Approved by coordinator (autonomous). Instruction-only change; per `memory-bank/policies/test-execution.md` no full
suite and no new runtime tests.

### Changes of this stage
- `.claude/commands/specsmd-master-agent.md`: five-step initialization, Personal Setup skill line.
- `integrations/installer/src/templates/manifest.json`: `personal-setup.md`, kind `managed`.
- `third_party/specsmd/UPSTREAM.yaml`, `third_party/specsmd/patches/first-run-setup.patch`: patch recording the
  command file, `master-agent.md` and `project-init.md`; `personal-setup.md` listed as project-owned overlay.
- `.gitignore`: `memory-bank/*.local.yaml` replaces `memory-bank/model-selection.local.yaml`.
- `personal-setup.md`: missing-ignore wording aligned with the new `.gitignore`.

### Validation
- `aidlc-sync verify` (coordinator, before the final wording edit of the overlay file): drift 0, OK.
- `npx vitest run test/cli/manifest.test.ts` in `integrations/installer` (coordinator): 25 passed of 25.
- Consistency and link check of changed markdown: every `.specsmd/aidlc/...` path referenced by `master-agent.md`,
  `personal-setup.md` and the command file exists; skill table, default flow and command file agree on
  `project-init`, `personal-setup`, `analyze`.
- Not run: full suite (not required), `aidlc-sync verify` after the overlay wording edit (profile denies the tool;
  the edited file is an overlay file, not a patch target).

### Acceptance Criteria
- [x] split-setup-detection AC-1, AC-2, AC-3
- [x] personal-setup-skill AC-1, AC-2, AC-3
