---
stage: plan
bolt: first-run-setup-master-c6e56de3
created: 2026-12-16T21:30:00Z
---

## Implementation Plan: first-run-setup

Approved by coordinator (autonomous).

### Objective
Master agent activation detects missing project setup and missing personal setup separately and asks only the
missing questions.

### Deliverables
- `.specsmd/aidlc/agents/master-agent.md`: activation runs `clodus doctor --json`, splits detection, replaces the
  one-time personal discovery offer (step 6) by the personal-setup flow.
- `.specsmd/aidlc/skills/master/personal-setup.md`: new skill.
- `.specsmd/aidlc/skills/master/project-init.md`: target_branch, test/coverage policy and verifiers questions;
  committed files only.
- `.claude/commands/specsmd-master-agent.md`: consistent initialization steps and skill list.
- `integrations/installer/src/templates/manifest.json`: entry for `personal-setup.md`, kind `managed`.
- Patch `first-run-setup` recorded with `aidlc-sync patch record`; `aidlc-sync verify` passes.

### Dependencies
- Key classification of `integrations/specsmd/src/shared/settings-overlay.ts` (autonomy `default_level` is
  project-only; `worktree_provider` is `both`; model-selection personal keys `client`, `executor`,
  `available_models`, `unavailable_models`).
- `clodus doctor --json` of bolt doctor-checks; `aidlc-models discover --personal`.

### Acceptance Criteria
- [ ] split-setup-detection AC-1: activation runs `clodus doctor --json`; project and personal gaps detected separately.
- [ ] split-setup-detection AC-2: missing project setup runs `project-init`; committed files only.
- [ ] split-setup-detection AC-3: a clone of an initialized project gets only personal questions.
- [ ] personal-setup-skill AC-1: skill asks language, clients and models, allowed personal keys, worktree provider.
- [ ] personal-setup-skill AC-2: writes only `CLAUDE.local.md` and `memory-bank/*.local.yaml`; never stages them.
- [ ] personal-setup-skill AC-3: re-run shows current values and changes only answered keys.
