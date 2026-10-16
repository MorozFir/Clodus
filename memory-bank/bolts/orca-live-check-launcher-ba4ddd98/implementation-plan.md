---
stage: plan
bolt: orca-live-check-launcher-ba4ddd98
created: 2026-10-11T21:00:00Z
---

## Implementation Plan: orca-live-check

### Objective

`bolt-complete.cjs` runs its git steps with the `aidlc-git` launcher of the work tree root when AIDLC_GIT_BIN is
unset (story bolt-complete-launcher).

### Deliverables

- `.specsmd/aidlc/scripts/bolt-complete.cjs`: `gitExecutable(cwd)` (AIDLC_GIT_BIN, then
  `<git top>/integrations/specsmd/bin/aidlc-git`, then `aidlc-git` on PATH), used by `runGit`.
- `vendor/specsmd/patches/git-workflow-wiring.patch`: re-recorded (last patch touching the file).

### Acceptance Criteria

- [x] AC-1 launcher of the work tree root; [x] AC-2 AIDLC_GIT_BIN wins; [x] AC-3 PATH fallback.

Approved by Egor Morozov (delegated).
