---
stage: implement
bolt: tool-guards-config-protection-6d7e2dab
created: 2026-12-11T14:40:00Z
---

# Implementation Notes - tool-guards

## Summary

Check configuration is classified in one pure module and enforced in three places: the worker check of the hook,
`aidlc-git integrate`, and the MR/PR description. The three locked test files pass.

## Files Changed

- [x] `integrations/specsmd/src/hook/path-rules-config.ts` - classification by basename and coverage by `owned_paths`
- [x] `integrations/specsmd/src/hook/worker-config-guard.ts` - new; denial of native writes, Bash output redirects and
  `tee` operands that target uncovered check configuration
- [x] `integrations/specsmd/src/hook/worker-profile.ts` - runs the guard for every marked call that the profile does
  not already deny, with or without a profile
- [x] `integrations/specsmd/src/git/commands/integrate.ts` - refusal (exit 3) in the pr, local-merge, `--continue` and
  already-merged rerun paths
- [x] `integrations/specsmd/src/git/finish/pull-request-file.ts` - section `## Check configuration changes`, listed in
  full in every condensation step

## Decisions

- **Owned paths at integration are read from a commit**: `bolt.md` is read from `HEAD` of the topic worktree (first
  parent of the merge on a rerun). During `--continue` the work tree already holds the record of the bolt branch, so
  reading the file would accept paths widened there.
- **Owned paths in the hook**: the record is read from the coordinator root when the call is bound to a run or carries
  `AIDLC_COORDINATOR_ROOT`, else from the work tree of the written file.
- **Relative path base**: the nearest work tree of the written file, so a bolt worktree nested under the coordinator
  root is judged by its own paths.
- **Links**: both the written name and the link target are checked.
- **Fail closed**: an unreadable bolt record owns nothing; an unparsable command that names check configuration and a
  target known only at run time whose name is check configuration are denied.
- **Outside any work tree**: a file that belongs to no work tree is not treated as project check configuration.

## Deviations

- The plan names `readBoltRecord` for the integration refusal; the record is read through `git show` for the reason
  above. A bolt record that is absent at that commit owns nothing.
- The rerun of an already merged bolt is also checked, which covers a merge committed by hand with the trailers.

## Conflicts Raised

None

## Green Gate

- Last green report: none at the time of writing
- Attempts in this round: 0
- Local runs: the three locked files with the tests of worker profile, worker marker, MR/PR file and integrate (20
  files, 230 tests passed); hook pre-tool-use, human interface and guard fixes, integrate, finish, pr, release and
  hotfix selections (25 files, 324 tests passed). The two selections overlap. Typecheck and eslint on the changed
  files passed. The full suite was not run.

## Dependencies Added

None

## Developer Notes

- The hook does not detect Bash writes other than output redirects and `tee` (for example `cp`, `mv`, `sed -i`);
  `integrate` is the enforcement point for those.
- A work tree without a coordinator root reads the bolt record of its own tree, which a run may have edited.
