# Coverage-driven supplemental test extension

Status: separate infrastructure bolt approved by the developer request to continue on 2026-11-10; scanner state mutation remains restricted to the future supported command.

## Problem

commit-scans-secrets-6d7e2dab has passing functional tests and stability but changed-branch coverage 122/182 (67.03%), below the unchanged 75% threshold. Its current phase is implementing. The installed phase machine has no supported return to supplemental test authoring except a real test/spec conflict. No such conflict was found; fabricating one would corrupt the evidence.

## Proposed separate infrastructure bolt

Add a narrowly authorized gate command for additive supplemental tests after a coverage-only green failure. It must check the actual latest green evidence, refuse unrelated failures or missing/stale proof, require a recorded decision, preserve all prior attempts/locks and the genuine original red, and transition through a recorded additive extension and a new lock. Existing tests cannot be removed or weakened. Newly passing supplemental cases are described as regression/coverage evidence, never new red failures.

The command must not change coverage thresholds, source selection, snapshots, attempt/review/fix-pass budgets or finding eligibility. It must refuse a completed bolt, pending conflict, concurrent mutation and absent original red/lock. An interrupted/refused transaction leaves state unchanged. The normal next action must be a supported lock, then the existing green attempt. Supplemental tests are authored by a separate sequential role.

The implementation follows the project verified construction process in its own isolated worktree. The stalled scanner keeps all files and evidence unchanged until the new command is integrated and its exact compatibility with the existing snapshot is verified. The toolkit command is then executed from the upgraded coordinator installation against the existing worker cwd; no hand editing of verification JSON or aborted/reinitialized history.

## Scanner follow-through

Author bounded specification-derived invalid catalog, malformed exclusion, sanitized execution-failure and multi-match predicate cases. Retain honest currently-passing results, all original generators/oracles and real gitleaks evidence. Run unchanged coverage and the remaining normal green attempt under the memory guard, two test workers, disk TMPDIR and shared test lock. Final human CP-C remains required.

## Alternatives rejected

Do not lower coverage, fabricate conflicts or failures, rewrite state, simplify production only to remove counters, or pretend a fresh init proves red against existing implementation.
