---
stage: implement
bolt: bolt-execution-finish-isolation-93c27685
created: 2026-11-02T12:00:00Z
---

# Implementation Notes - bolt-execution

## Summary

`aidlc-run finish` no longer runs the completion script or commits in the bolt worktree: for outcome `completed` it
requires the bolt record to be complete and committed on the bolt branch and refuses otherwise, naming the missing
completion. `aidlc-git integrate` runs from the dist of the running `aidlc-run`, and `finish` is refused under the
worker role before anything is read or written. `bolt-complete.cjs` runs the dist beside a pinned launcher directly.

## Files Changed

- [x] `integrations/specsmd/src/run/finish.ts` - refuses `AIDLC_ROLE=worker` first (`RunRefusedError`, exit 3), before the
  bolt record, run state or run records are touched; doc comment updated.
- [x] `integrations/specsmd/src/run/integration.ts` - the `complete` step only checks the bolt record (complete and
  committed) and executes nothing from the bolt worktree; no completion script call, no staging or commit in the bolt
  worktree; `integrate` unchanged in source of the entry point (`GIT_ENTRY` of the running toolkit, topic worktree as
  working directory).
- [x] `integrations/specsmd/src/run/cli.ts` - the worker-only branch of the finish root resolution is removed; the
  refusal is in `finishRun`.
- [x] `integrations/specsmd/src/run/brief.ts` - the run brief states that the worker completes and commits the bolt
  record and reports done, and the coordinator then ends the run with `aidlc-run finish`.
- [x] `.specsmd/aidlc/scripts/bolt-complete.cjs` - `AIDLC_GIT_BIN` naming a launcher
  `<root>/integrations/specsmd/bin/aidlc-git` runs `node <root>/integrations/specsmd/dist/bin/aidlc-git.js`; other
  values run as given.

## Decisions

- **Refusal in `finishRun`**: the program is the enforcement point, so every caller (CLI, library) is covered; the
  worker allow list entry is defense in depth and is handed over (below).
- **Record must be committed**: a complete but uncommitted record would not reach the topic branch through the merge,
  so it is refused like an incomplete one.
- **Launcher bypass inside `bolt-complete.cjs`**: the launcher selects its dist from the git top level of its working
  directory (the bolt worktree); running the dist beside the pinned launcher avoids editing the launcher, which is outside
  the owned paths.
- **Not covered**: git hooks and repository-local git configuration of the bolt worktree apply to the git queries
  that read the bolt record; they are shared repository configuration written outside the worker profile. Recorded as
  accepted limit for CP-C.

## Deviations

- `bolt-complete.cjs` is outside `production_globs` of the profile, so changed-line coverage does not count it; it is
  covered by `integration.test.ts` (script run on a fixture).
- Handed over, not done in this bolt: removal of `finish <bolt>` from the worker allow list in `profile.ts`
  (`finish-refused-for-worker#AC-2`, bolt of `human-interface-guards`); description of the order in skills and docs in
  both languages (`worker-completes-record-order#AC-2`, docs-sync bolt).

## Conflicts Raised

Three tests outside the locked set asserted the superseded behaviour; each is raised as a test-wrong conflict and
amended after resolution:
- `integration-fixes.test.ts` f-ac284ea98ddf (finish runs `bolt-complete.cjs` from the coordinator root) - c-bfa13ca53dc1
- `integration-fixes.test.ts` f-e76a97accaee (`AIDLC_GIT_BIN` pinned during finish) - to be raised after the first
- `findings-r2.test.ts` f-f2f5b5b7d843 (a worker finishes its own run) - to be raised after the second

## Settlement of listed findings (bolt-execution-wiring-44ef99e2)

- f-ac284ea98ddf: fixed; repro `finish.test.ts` "finish-no-worktree-code#AC-1 finish runs no planted marker ...".
- f-b3e28a7427d3: fixed; "finish-no-worktree-code#AC-3 ... never the dist of the bolt worktree".
- f-e76a97accaee: fixed; same test; the old repro in `integration-fixes.test.ts` is replaced by it.
- f-e86b10aa8711: fixed; the completion step is dropped from `finish`; "worker-completes-record-order#AC-1 ... finish
  runs no completion script and makes no commit or staged change there".
- f-2a457319418b: fixed; same test (finish no longer runs `bolt-complete.cjs`, which committed and integrated).
- f-92c25d3edcb3: fixed; "finish-no-worktree-code#AC-2 ... refuses a record not complete and committed" replaces the
  failure of the first finish of an in-progress isolated bolt with a named refusal.
- f-9e3f5ee8b893: fixed in the part owned here: "finish-refused-for-worker#AC-1 finishRun refuses under
  AIDLC_ROLE=worker ..." and the cli test; the allow list entry is handed over to `human-interface-guards`.
- f-37ab4b13a86e: fixed; `finish` no longer stages `memory-bank` or commits in the bolt worktree.
- f-268ad253bb4d: fixed; the repro of the pinned variable is replaced by tests that plant executable markers and
  assert they never run (`finish-no-worktree-code#AC-1`, `#AC-3`).

## Green Gate

- Last green report: pending (run by the coordinator)
- Attempts in this round: 0

## Dependencies Added

None.

## Developer Notes

The finding mapping above is by title and location in `review-findings.md` of `bolt-execution-wiring-44ef99e2`;
verify at CP-C.
