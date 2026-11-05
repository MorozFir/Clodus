---
intent: parallelisation-followups-93c27685
phase: inception
status: inception-complete
updated: 2026-10-30T15:00:00Z
---

# parallelisation-followups-93c27685 - Unit Decomposition

## Requirement-to-Unit Mapping

- **FR-11** Review only at the end of the bolt, always -> `verification-gate`
- **FR-5** Execution limits enforced by the gate -> `verification-gate`
- **FR-6** Verify loop deadlock and gate maintenance -> `verification-gate`
- **FR-1** `aidlc-run finish` never executes code of the bolt worktree -> `bolt-execution`
- **FR-2** Run state and integration correctness of `aidlc-run` -> `bolt-execution`
- **FR-7** Effort resolution per model -> `bolt-execution`
- **FR-3** Worker command guard and decision guard -> `human-interface`
- **FR-4** Question path through Orca -> `human-interface`
- **FR-8** Git model residuals -> `git-model`
- **FR-9** Merge request text within the host limit -> `git-model`
- **FR-10** Question metrics and metrics accuracy -> `process-metrics`
- **NFR** Documentation, vendored flow, no regression -> `methodology-docs`
- **NFR** Documentation, vendored flow, no regression -> `methodology-docs`

## Units

### Unit 1: verification-gate

**Description**: `aidlc-gate`: one review round at the end of every bolt, gate-side execution limits, and verify-loop maintenance.

**Assigned Requirements**: FR-11, FR-5, FR-6

**Dependencies**: verification-gate-loop-fixes, verification-gate-single-review

**Bolts**: verification-gate-single-review-93c27685, verification-gate-loop-fixes-93c27685, verification-gate-limits-93c27685

### Unit 2: bolt-execution

**Description**: `aidlc-run` start/finish/run state: no code of the bolt worktree executes in the coordinator, admission and integration are exact, effort follows the resolved model.

**Assigned Requirements**: FR-1, FR-2, FR-7

**Dependencies**: bolt-execution-finish-isolation, verification-gate-single-review

**Bolts**: bolt-execution-finish-isolation-93c27685, bolt-execution-run-state-93c27685, bolt-execution-effort-93c27685

### Unit 3: human-interface

**Description**: Worker command guard, decision guard and the question path through Orca.

**Assigned Requirements**: FR-3, FR-4

**Dependencies**: bolt-execution-run-state, verification-gate-single-review

**Bolts**: human-interface-guards-93c27685, human-interface-question-path-93c27685, human-interface-guard-high-fixes-93c27685, human-interface-sed-whitespace-93c27685, human-interface-ansi-c-quoting-93c27685, human-interface-topic-worktree-93c27685, human-interface-symlink-roots-93c27685, human-interface-stop-hook-coordinator-93c27685, human-interface-stop-hook-session-identity-93c27685, human-interface-stop-hook-worker-text-93c27685

### Unit 4: git-model

**Description**: Residual defects of the git model and a merge request text within the host limit.

**Assigned Requirements**: FR-8, FR-9

**Dependencies**: git-model-residuals, verification-gate-single-review

**Bolts**: git-model-residuals-93c27685, git-model-merge-request-93c27685

### Unit 5: process-metrics

**Description**: Question latency from real events and accuracy fixes of `aidlc-metrics`.

**Assigned Requirements**: FR-10

**Dependencies**: human-interface-question-path

**Bolts**: process-metrics-questions-93c27685

### Unit 6: methodology-docs

**Description**: Bilingual documentation and vendored-flow consistency for the intent.

**Assigned Requirements**: NFR

**Dependencies**: bolt-execution-effort, git-model-merge-request, human-interface-guards, human-interface-question-path, process-metrics-questions, verification-gate-limits

**Bolts**: methodology-docs-docs-sync-93c27685

## Bolt Sequence

`verification-gate-single-review` (FR-11) runs first; every other bolt requires it directly or transitively.

```text
single-review ─┬─► loop-fixes ──► limits ──────────────────────────────┐
               ├─► finish-isolation ──► run-state ──► question-path ──► questions ──┤
               ├─► effort ──────────────────────────────────────────────────────────┤
               ├─► guards ──────────────────────────────────────────────────────────┼─► docs-sync
               └─► git-model residuals ──► merge-request ───────────────────────────┘
```

Wave 2 holds five independent bolts (`loop-fixes`, `finish-isolation`, `effort`, `guards`, `residuals`), within the
default `max_parallel_bolts` of 5; their `owned_paths` do not overlap.
