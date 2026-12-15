# Development validation policy

Decision date: 2026-11-26.
Authority: explicit user instruction to persist batch-based development and stop running tests after every small edit.
Scope: all project development sessions, worktrees, coordinators, workers and subagents. Preserve existing resource limits and required verification gates.

## Change batches and check selection

Finish a coherent implementation or repair batch before running validation. Read and review all known in-scope defects together; do not alternate a full fixture or suite run with each small edit. Choose the smallest check that answers a concrete question about the changed behavior.

| Change | Development check | Broader validation |
|---|---|---|
| Documentation, instructions, comments or metadata without executable behavior changes | Diff, mirrored-content consistency, references and format as needed | No runtime suite solely for these edits; required integration rules still apply |
| Local source change | Relevant existing test or focused static check after the batch | Required full verification after the implementation batch is ready |
| Shared interface, execution configuration, dependency or fixture/harness change | Consolidated static checks, then one representative pilot after known setup defects are fixed | Affected groups, then the required full suite at its verification/integration boundary |
| Failed validation | Diagnose retained reports first, batch the known fixes, rerun the failed or invalidated checks | Broaden only when the changed dependency graph or evidence warrants it |

The genuine TDD red and locked acceptance criteria remain mandatory where the bolt type requires them. Do not add tests for reversible low-impact edits merely to mirror the implementation. A regression test must exercise relevant behavior or a demonstrated failure.

## Reuse and invalidation

A prior pass can be reused only while its declared relevant source, test, dependency, tool, configuration and execution-context identities remain valid. Record the original evidence path and what was compared. Recheck the specific changed inputs rather than rehashing every historical artifact after each edit. Required fresh gate captures and integrity checks remain required.

Restarting a session, changing the coordinator, writing a receipt, formatting unrelated documentation or handing off a task does not itself invalidate a check. A new namespace, compiler, dependency, selector or relevant source change may invalidate it. Reuse must never claim a new execution, preserve a pass across changed inputs, or replace a required genuine gate run. Failures remain failures in their original history.

Consolidate independent syntax, format and type diagnostics for a finished batch. After they pass, repeat them only for changed or invalidated inputs. Do not rerun a successful full build, install or whole test suite simply because the next workflow step started.

## Fixture and resource cost

Before an expensive fixture run, identify its selected cases, expected setup, data copying/hashing and existing resource limits. Prefer a relevant isolated case during development. Avoid unrelated repository-wide copying, hashing and discovery on each edit. Reuse immutable preparation only where the fixture's isolation and freshness contract explicitly permits it; do not weaken current fingerprint, lock or ownership checks.

Run the required full suite once the final change batch is ready at the designated verification or integration boundary. A later relevant change invalidates the affected result and must receive appropriate validation. This policy does not disable coverage or stability, change suite selection, remove locked tests, suppress failures, reset attempts or consume official gate budgets through ad hoc diagnostic labels. Keep the existing shared slot and memory/disk controls.

## Handoffs and reporting

Every task handoff states:

1. The change batch and affected behavior.
2. The selected checks and why they are relevant.
3. Reusable evidence, its input identities, and remaining unrun checks.
4. The condition requiring a broader or final full run, plus applicable resource limits.

Pass this policy to nested and resumed tasks without restarting active work or silently modifying a frozen baseline. When a policy update changes a protected input, record the explicit change and review its effect before the next affected run; do not refresh historical evidence.

Distinguish protected files, test definitions, individual cases, assertions, fixtures and selection-filtered rows. A filtered or unrun row is not a pass. Preserve the original test/tool error separately from evidence, reporting and cleanup failures; observers must not destroy the primary report.

Project-facing guides: [English](../../docs/en/verification/test-execution.md) and [Russian](../../docs/ru/verification/test-execution.md).
