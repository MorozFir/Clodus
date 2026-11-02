---
stage: verify
bolt: human-interface-guards-93c27685
created: 2026-11-03T00:00:00Z
---

# Verification Report - human-interface (guards)

## Summary

One review round (single-round rule). Roles security, functional and edge-case reported; 23 findings were ingested, 12
went to an independent refuter (10 confirmed, 2 unverified). Decision: `done` (`single-round`). No finding is settled
yet; settlement is made at CP-C.

| Severity | Count |
|----------|-------|
| critical | 0 |
| high | 2 |
| medium | 15 |
| low | 4 |
| info | 2 |

Gates: red ok; green attempt 1 failed (two launcher tests unrelated to the bolt), attempt 2 passed on tree
`cf6d2aa66423f4fc0572970b54b60e93f818ef47`, changed-line coverage 0.9402.

## Open load-bearing findings

| Finding | Severity | Location | Title | Recommendation |
|---------|----------|----------|-------|----------------|
| f-4964e6c868b2 | high | `run/questions/worktrees.ts:83` | bolt worktree questions fall back to the bolt worktree instead of the topic worktree | fix |
| f-b2cca47e5002 | high | `hook/worker-read-forms.ts:169` | sed label ended at `}` hides a `w`/`e` command after `;` behind a text command | fix |
| f-f90e0a9f4e7b | low | `hook/worker-profile.ts:708` | quoted `~` in a `git --output` file option is still resolved as the home directory | deferred |

Both high findings are regressions of this bolt: `labelEnd` ends a sed label at `}` where GNU sed does not, and
`resolveCoordinatorRoot` returns the bolt worktree when the trusted lookup finds no topic worktree, so a worker question
is written where the coordinator does not read it.

## Other findings and recommendations

| Finding | Severity | Title | Recommendation |
|---------|----------|-------|----------------|
| f-815f85246aef | medium | `aidlc-run ask` without loop state resolves to the bolt worktree | fix (same cause as f-4964e6c868b2) |
| f-5e0dcd0b1065 | medium | coordinator-root change has no test | fix (repro test with the fix pass) |
| f-687aa23eb2fc, f-9c183466242e, f-7a0e1db94a6f | medium | `xargs --max-lines` takes an optional value; the guard skips the real command | fix (one small change in `XARGS_LONG_VALUES`); otherwise deferred, backed by `gate/loop/worker-role.test.ts::PC-1 refuses a gate command started by xargs` |
| f-5200a19fe9be, f-e3199de2199a | medium | `ssh` remote words are re-parsed remotely | deferred (text guard; remote shell does not inherit `AIDLC_ROLE`) |
| f-88d619f1c68d, f-61d65a62ee44 | medium | stdin-shell check misses launchers, `sh -`, `bash -s ARG` | deferred |
| f-74f1bd8d34d3, f-ac9e51b82add | medium | `hasGluedGroup` defeated by an adjacent or escaped quote or a blank | deferred |
| f-8663dc196ea7, f-a497924f4ad4 | medium | xargs short option clusters (pre-existing) | deferred |
| f-29123c509075, f-52028af2259d | medium | zsh `=cmd` redirect target, precommand modifiers (pre-existing) | deferred |
| f-1601f1d4890e | low | glued-group check denies heredoc bodies and comments | accepted (fail closed) |
| f-f488d09a32df | low | `process.cwd()` outside the try block fails open when it throws | deferred |
| f-d7cbfbd88dd9 | low | traceability of AC-2 maps no test for clustered sed options and `git grep` pager | accepted (document) |
| f-a384ea3637e2 | info | quoted `~` fixed for redirect targets only | deferred |
| f-48268986d32f | info | wording "zsh grammar is used" | accepted |

## Acceptance criteria

- `guard-findings-settlement#AC-1`, `#AC-2`: document check against the table in `vc-03-implementation-notes.md`; the
  functional verifier could not open the notes, so the cited tests were confirmed only for the three `findings-r3` names.
- `launcher-and-decision-guard#AC-2`: not met by a test; see f-4964e6c868b2 and f-5e0dcd0b1065.

## Manual criteria for CP-C

- `guard-findings-settlement#AC-1`, `#AC-2`, `launcher-and-decision-guard#AC-2` (see above).

## Limits

Refuter lens `independent` only. The edge-case and functional reports were traced through the code; no test was run
in the verify stage (the permission profile refused the commands).
