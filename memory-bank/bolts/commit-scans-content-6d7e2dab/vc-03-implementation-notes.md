---
stage: implement
bolt: commit-scans-content-6d7e2dab
created: 2026-12-10T20:52:34Z
---

# Implementation Notes - commit-scans

## Summary

The staged-diff scan of `pre-commit` now applies two more rules: invisible characters in scoped instruction files and personal home paths in scoped public files. Both read the same added lines as the secret rule. Build, typecheck, lint, the prettier check of `src/hook` and `vitest run src/hook/git-hook` (7 files, 126 tests) passed.

## Files Changed

- [x] `integrations/specsmd/src/hook/scans/unicode.ts` - scope and detection of the listed code points; replaces the stub
- [x] `integrations/specsmd/src/hook/scans/personal-paths.ts` - scope, home path forms and placeholder names; replaces the stub
- [x] `integrations/specsmd/src/hook/scans/staged-secrets.ts` - runs the three rules over one reading of each staged file; the entry point is renamed to `scanStaged` and its report carries the rule id
- [x] `integrations/specsmd/src/hook/git-hook.ts` - prints each line under `secret`, `unicode` or `personal-path`

## Decisions

- **One pass, rule table**: a file is diffed once, and only when at least one rule covers its path.
- **Allow-list**: applied to the secret rule and passed to `gitleaks`; the other two rules ignore it.
- **Limits per rule**: each rule prints at most 50 locations and one summary line with its total, so a rule with many findings does not hide another.
- **Withheld paths**: the existing withholding of paths that hold a secret shape applies to all three rules. Matched line content is never printed.
- **Name boundary**: a home path name starts with a letter or digit and may contain `_`, `.` and `-`; trailing dots and hyphens are dropped, so a placeholder at the end of a sentence still passes.

## Deviations

None from `vc-01-plan.md`. The renamed scan entry point is internal and not among the interfaces of the plan.

## Conflicts Raised

None

## Green Gate

- Last green report: none; the gate was not run in this stage
- Attempts in this round: 0

## Dependencies Added

None

## Developer Notes

- The listed characters are written as escapes in `unicode.ts`; keep them that way, a literal character fails lint and is invisible in review.
- A byte order mark added at the start of a scoped file is refused, as U+FEFF is on the list.
- A read failure of the staged changes is still reported under the `secret` rule and refuses the commit.
