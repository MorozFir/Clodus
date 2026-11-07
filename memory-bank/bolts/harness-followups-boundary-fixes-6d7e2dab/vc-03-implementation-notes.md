---
stage: implement
bolt: harness-followups-boundary-fixes-6d7e2dab
created: 2026-11-07T17:34:09Z
---

# Implementation Notes - harness-followups

## Summary

Git pathname streams now use literal stdout while ordinary text consumers retain trimming and contextual failures. Reconciliation records are reserved exclusively after ancestor checks and expose only bounded, validated title metadata with locally derived worktree guidance. The four bounded generated properties and existing finite regressions pass without changing trust policy or dispatch rules.

## Files Changed

- `integrations/specsmd/src/git/worktree/git-run.ts`: separates literal output from trimmed text with shared contextual command errors.
- `integrations/specsmd/src/git/suite/content-boundary.ts`: reads NUL-delimited ignored and committed path streams without trimming.
- `integrations/specsmd/src/run/launch-reconciliation.ts`: validates containment and ancestors, refuses special files and oversized records, uses no-follow nonblocking reads and descriptor identity checks, and validates stored metadata against the current command.
- `integrations/specsmd/src/run/launch.ts`: retains the exclusive record descriptor across creation, stores pending or ambiguous state without process stdout/stderr, and preserves bounded title and worktree reconciliation guidance.
- `integrations/specsmd/src/run/start.ts`: supplies the allowed root to reconciliation reservation.

## Decisions

- Existing records always block creation; invalid records do not supply diagnostics.
- Record parsing is bounded to 8192 bytes; titles are limited to 256 characters and reject control/format characters.
- Filesystem checks reject observed symlink ancestors and final symlinks. Portable path-based ancestor checks do not promise protection against concurrent ancestor replacement.
- Existing diagnostic control-character escaping remains unchanged.

## Deviations

None in production scope.

## Conflicts Raised

Conflict `c-9de2ece30be1`, criterion `literal-path-and-reconciliation-boundaries#AC-1`, concerned the generated public pathname property requiring literal control characters in diagnostics despite existing oneLine escaping. Resolved as test-wrong by the supported procedure; lock epoch 2 preserves generated pathname inputs and verifies raw identity through structured result.files plus escaped stderr. No diagnostic renderer or production scope change was made.

## Green Gate

Not run by this implementation step.

## Dependencies Added

None.

## Developer Notes

- Initial selected run reproduced five failures and four passing regression guards.
- After the supported oracle amendment, targeted Vitest run: 14 files, 125 tests passed. Files: git/worktree/git-run-boundary; git/commands/finish-boundary-properties, integrate-boundary-properties, finish-followups, finish-trusted-ignored, integrate-followups, integrate-recovery, integrate-rerun, integrate-continue; run/launch-boundary-properties, launch-followups, launch, launch-public, launch-wait-run (all .test.ts under src/).
- This includes all four seeded generated properties with unchanged sample counts (15, 21, 24, 24) and finite trust, recovery, dispatch definition and readiness matrices.
- After the final absolute-root validation/refusal cleanup, launch-boundary-properties and launch-followups passed again: 2 files, 11 tests.
- npm run build, npm run typecheck, npm run lint and npm run format:check passed; final helper ESLint and Prettier checks passed.
- Hermetic manual checks against the built reconciliation helper passed: FIFO record, outside path, final symlink, ancestor symlink and forged command metadata all refuse without confidential fixture data in diagnostics.
- git diff --check passed. No live launch or real credentials were used.
