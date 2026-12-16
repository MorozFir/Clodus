---
stage: implement
bolt: first-run-setup-master-c6e56de3
created: 2026-12-16T21:45:00Z
---

## Implementation Walkthrough: first-run-setup

Approved by coordinator (autonomous).

### Changes
- `.specsmd/aidlc/agents/master-agent.md`: activation step 2 runs `clodus doctor --json` and detects project and
  personal setup separately; steps 3 to 5 route to `project-init`, `personal-setup` or `analyze`; step 6 (one-time
  personal discovery offer) replaced by the personal-setup flow; skill table and default flow updated.
- `.specsmd/aidlc/skills/master/personal-setup.md`: new skill (current values, language, clients and models through
  `aidlc-models discover --personal`, personal keys per the key classification, worktree provider; writes only
  `CLAUDE.local.md` and `memory-bank/*.local.yaml`; never stages; autonomy level never written, only
  `aidlc-run autonomy set`; only answered keys change).
- `.specsmd/aidlc/skills/master/project-init.md`: step 9 (target_branch, test and coverage policy, verifiers; committed
  files only); step 8 limited to project mode.

### Pending (denied by the permission profile, escalated)
- `.claude/commands/specsmd-master-agent.md` edit (profile denies `.claude/**`).
- `integrations/installer/src/templates/manifest.json` entry for `personal-setup.md` (no allow rule).
- `aidlc-sync patch record` and `aidlc-sync verify` (no allow rule).

### Acceptance Criteria
- [x] split-setup-detection AC-1, AC-2, AC-3 (instructions)
- [x] personal-setup-skill AC-1, AC-2, AC-3 (instructions)
