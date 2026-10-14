---
stage: implement
bolt: orca-live-check-launcher-ba4ddd98
created: 2026-10-11T21:00:00Z
---

## Implementation Walkthrough: orca-live-check

- `gitExecutable(cwd)` added before `runGit`; `runGit` resolves the executable per call from its working directory,
  so `commit` uses the bolt worktree launcher and `integrate` the topic worktree launcher.
- Header comment (EN, RU) describes the order. Patch `git-workflow-wiring` re-recorded with `aidlc-sync patch record`;
  `aidlc-sync verify`: OK, drift 0.

Approved by Egor Morozov (delegated).
