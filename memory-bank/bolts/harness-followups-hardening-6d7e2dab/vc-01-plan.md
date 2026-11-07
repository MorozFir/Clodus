---
stage: plan
bolt: harness-followups-hardening-6d7e2dab
---

# Verification Plan

## Criteria

Stable references are `deferred-harness-findings#AC-1` through `#AC-10`.


- `deferred-harness-findings#AC-1`: A retry after interruption cannot finalize integration without a passing suite result for the resulting commit. Evidence: regression tests for `f-024b4af89810`; existing assertions and configured thresholds remain unchanged.
- `deferred-harness-findings#AC-2`: The suite trust boundary for merged Makefile/package scripts is explicit and covered by adversarial integration tests; execution cannot silently weaken the configured checks. Evidence: regression tests for `f-840d38a116ef`; existing assertions and configured thresholds remain unchanged.
- `deferred-harness-findings#AC-3`: Finish refuses untrusted ignored content and tracked content differing from the commit, including skip-worktree and assume-unchanged modifications. Ignored untracked content is permitted only by an explicit versioned suite.trusted_ignored_paths entry; absence of that list means no trusted ignored paths. Trusted ignored paths never exempt tracked modifications. Evidence: regression tests for `f-6e724cee72c1`; existing assertions and configured thresholds remain unchanged.
- `deferred-harness-findings#AC-4`: Concurrent add/add model-run records merge without loss and without a conflict. Evidence: regression tests for `f-4efb410a1edf`; existing assertions and configured thresholds remain unchanged.
- `deferred-harness-findings#AC-5`: A staged-only change cannot produce a clean-commit suite pass. Evidence: regression tests for `f-b86911ba92df`; existing assertions and configured thresholds remain unchanged.
- `deferred-harness-findings#AC-6`: Suite extraction errors identify operation/path and preserve the primary outcome when temporary-directory cleanup also fails. Evidence: regression tests for `f-aaf531fd610b`; existing assertions and configured thresholds remain unchanged.
- `deferred-harness-findings#AC-7`: Gate and bolt-type completion hints use the same absolute completion command allowed by the profile. Evidence: regression tests for `f-b4ec9ea2973a, f-21a0bf9dc40e`; existing assertions and configured thresholds remain unchanged.
- `deferred-harness-findings#AC-8`: Completion commands and permission matching work for coordinator paths containing spaces without shell reinterpretation. Evidence: regression tests for `f-798aef6c3aa0`; existing assertions and configured thresholds remain unchanged.
- `deferred-harness-findings#AC-9`: Readiness failures distinguish timeout from non-timeout command errors and preserve useful command diagnostics. Evidence: regression tests for `f-4695f352ccc7`; existing assertions and configured thresholds remain unchanged.
- `deferred-harness-findings#AC-10`: A created terminal with an unusable returned handle is reported with actionable reconciliation evidence and cannot be retried blindly. Evidence: regression tests for `f-f2b17cc5172e`; existing assertions and configured thresholds remain unchanged.


## Scope

Production and test globs are the unchanged `ts` profile globs in memory-bank/verification.yaml, constrained further by bolt.md owned_paths. No stub files. Source changes are limited to integration/recovery, finish verification, suite helpers, launch/profile/brief, completion hints, vendored patches and .gitattributes. Bolt artifacts and unit construction records are stage artifacts. Public interfaces remain the existing integrate, intent finish, launch and complete-check commands.

## Approved suite trust contract

The command argv list is loaded from the pre-merge topic commit. Before executing it against a merge, fail closed if tracked Makefile, makefile, GNUmakefile (at any depth) or package.json script definitions differ from that pre-merge tree, including additions, deletions and renames. An intentional change requires human review and the existing explicit --skip-suite --reason path; a skipped result never qualifies as a passing suite result. Apply this to normal integration, continue and interrupted-integration recovery. No new implicit approval or weakening of checks.

This protects known make/npm dispatch definitions, not arbitrary transitive programs: configured custom executables, make includes, shell files, test configuration, dependencies, binaries and environment remain trusted reviewed inputs. Claim only this explicit boundary; do not claim arbitrary script integrity. Coordinator accepted this bounded contract in msg_cc46d84a0c48. Compare only package.json scripts, not other fields. Invalid or unreadable definitions fail closed with operation/path context. No skip is authorized for this run.

## Planned traceability

1. AC-1: interrupted merge with no, failed, skipped or mismatching suite evidence retains the branch/worktree; a passing exact commit permits cleanup. Recovered execution cannot use unrelated HEAD evidence.
2. AC-2: adversarial make target and npm scripts replacement, nested definitions, additions/deletions, --continue and recovery refuse before execution; unchanged dispatch definitions permit the suite. Explicit skip remains non-passing. Contract approved by coordinator msg_cc46d84a0c48.
3. AC-3: ignored files, skip-worktree and assume-unchanged tracked modifications cannot yield a clean-commit pass; genuine clean worktree succeeds. Hermetic public finish tests.
4. AC-4: real git add/add merges of model-runs.jsonl preserve both distinct records without conflict. Existing .gitattributes union rule is present: reproduce actual trigger rather than assuming it is still broken.
5. AC-5: staged-only public finish refusal with no suite invocation. Current status code already checks staged entries: retain as a regression guard if it passes initially; do not fabricate a red failure.
6. AC-6: retained historical EACCES/EBUSY evidence is memory-bank/bolts/integration-suite-hardening-6d7e2dab/f-aaf531fd610b-evidence.md. Temporary extraction was removed by prerequisites. Test equivalent current committed-configuration read/list/parse failures for operation/path/commit context and primary failure preservation without temporary cleanup. Existing passing cases are regression guards; no historical gate-FIXED claim.
7. AC-7: complete-check next command and bolt-type guidance agree with absolute coordinator completion command in profile/brief.
8. AC-8: completion path spaces, quotes and shell metacharacters execute exactly the intended node script and match permission command; plain path compatibility.
9. AC-9: non-timeout wait failure carries diagnostics and avoids timeout classification; real timeout and unsatisfied wait remain distinct from command errors; no dispatch after failure.
10. AC-10: unusable created handle retains actionable reconciliation evidence including worktree/command/output, refuses dispatch and blind retry; usable handle succeeds.

Every planned red test must fail for an accepted behavioral assertion before implementation. Passing prerequisite behavior belongs in regression guards with explicit manual/human classification where required, not in a fabricated red test. The test author determines exact test IDs and records them in vc-02-test-plan.md.

## Properties

For any recovered integration, deletion of branch/worktree SHALL require passing suite evidence for its resulting commit, except an explicitly requested human --skip-suite --reason which records skipped evidence only and never permits intent finish to treat it as passed. For any tracked worktree content differing from HEAD or ignored input outside the committed explicit trust list, finish SHALL refuse a clean-commit pass. For any completion path, shell metacharacters SHALL remain literal arguments. For any readiness command error, dispatch SHALL not occur. Use bounded adversarial/property cases where they add observable coverage.

## Security surface

Untrusted bolt tree and manual merge resolutions cross into the topic worktree; suite-result persistence controls destructive cleanup. Git index flags and ignored files cross the clean-commit evidence boundary. Shell command rendering crosses path-to-executable and permission matching boundaries. Orca process output crosses readiness and terminal reconciliation boundaries. Sinks: project command execution, suite record writes, branch/worktree removal and dispatch. JSON records and role outputs are data; gate-owned files are only written by aidlc-gate.

## Loop settings

One review round after green; default max_fix_passes 1. Ten criteria touch recovery and command boundaries, so keep all default coverage, stability, retry budgets, locks and reviewer roles. No threshold or command override. Run format:check in addition to build/typecheck/lint before green and completion.

## Decisions and provenance

No memory-bank/standards/decision-index.md exists. Prerequisite reports read: integration-suite-discover-stability, integration-suite-hardening and worker-launch-hardening. Historical model assignments, findings, usage and test evidence remain unchanged. Frozen assignment of this bolt is Codex gpt-6.1-sol with client_effort null; do not invent runtime effort or usage. Native separate role contexts were explicitly authorized by coordinator msg_5933054662bf; no extra Orca workers. No enforced worker profile or inherited worker marker is claimed.

## AC-3 refinement approved by the developer

The developer selected option 1 after c-9d72d42bb953. The authoritative refinement is memory-bank/intents/harness-guards-6d7e2dab/decisions/finish-trusted-ignored-paths.md. Prior strict ignored refusal evidence remains historical; add the trusted/untrusted distinction through the supported test amendment before further implementation. Configuration scope is extended only to config.ts, config-trusted-ignored.test.ts and the versioned memory-bank/git.yaml.
