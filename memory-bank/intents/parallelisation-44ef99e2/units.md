---
intent: parallelisation-44ef99e2
phase: inception
status: units-decomposed
updated: 2026-10-19T18:10:00Z
---

# parallelisation-44ef99e2 - Unit Decomposition

## Requirement-to-Unit Mapping

- **FR-1** Measurement baseline and metrics -> `process-metrics`
- **FR-2** Execution backends for a bolt -> `bolt-execution`
- **FR-3** Decision rules: orchestration vs subagents -> `bolt-execution`
- **FR-4** Coordinator loop over a bolt DAG -> `bolt-execution`
- **FR-5** Resource limits -> `bolt-execution`
- **FR-6** Single human interface (question routing) -> `human-interface`
- **FR-7** Non-interactive workers (permissions) -> `bolt-execution`
- **FR-8** Three autonomy levels -> `human-interface`
- **FR-9** Human-only decisions enforced for workers -> `human-interface`
- **FR-10** Topic branch and configurable target -> `git-model`
- **FR-11** No stage branches -> `git-model`
- **FR-12** Bolt branches only where needed, short names -> `git-model`
- **FR-13** One merge commit per integration, no record commits -> `git-model`
- **FR-14** Upstream sync policy -> `git-model`
- **FR-15** Migration of existing intents -> `git-model`
- **FR-16** Rules, skills and documentation -> `methodology-docs`

## Units

### Unit 1: process-metrics

**Description**: `aidlc-metrics` CLI: process metrics from git history, memory-bank, run records and the coordinator
event log; baseline report before the change and comparison report after it.

**Assigned Requirements**: FR-1

**Dependencies**: none for the baseline; the final report needs every other unit.

**Bolts**: process-metrics-baseline-44ef99e2, process-metrics-report-44ef99e2

### Unit 2: bolt-execution

**Description**: `aidlc-run` CLI: bolt runner contract with `orca`, `subagent` and `session` backends, backend
selection rules, worker permission profiles, bolt DAG scheduling with `max_parallel_bolts` (default 5) and resource
limits, resumable loop state, cleanup.

**Assigned Requirements**: FR-2, FR-3, FR-4, FR-5, FR-7

**Dependencies**: none (the spike bolt first).

**Bolts**: bolt-execution-spike-44ef99e2, bolt-execution-runner-44ef99e2, bolt-execution-scheduler-44ef99e2

### Unit 3: human-interface

**Description**: autonomy levels (`memory-bank/autonomy.yaml`, intent override), decision records, human-only guard
for workers, question events, coordinator inbox and event log, Orca and subagent question bridges, notifications.

**Assigned Requirements**: FR-6, FR-8, FR-9

**Dependencies**: `bolt-execution` (runner contract and worker markers) for question routing.

**Bolts**: human-interface-autonomy-44ef99e2, human-interface-questions-44ef99e2

### Unit 4: git-model

**Description**: `aidlc-git` on the simplified model: intent start on the developer's branch, configurable target, no
stage branches, `bolt/<bolt-id>` branches only for isolated bolts, one merge commit with a bolt trailer, integration
state from git, upstream sync policy, migration of existing `git:` blocks and removal of the legacy path.

**Assigned Requirements**: FR-10, FR-11, FR-12, FR-13, FR-14, FR-15

**Dependencies**: none.

**Bolts**: git-model-branches-44ef99e2, git-model-integration-44ef99e2, git-model-migration-44ef99e2

### Unit 5: methodology-docs

**Description**: skills (coordinator loop in construction, inception and operations without stage branches), agents,
bolt types, CLAUDE.md sections 3-4, `memory-bank/git.yaml`, docs `docs/en` and `docs/ru`, memory practice reduced to
pointers.

**Assigned Requirements**: FR-16

**Dependencies**: `bolt-execution`, `human-interface`, `git-model`.

**Bolts**: methodology-docs-skills-44ef99e2, methodology-docs-guide-44ef99e2

## Dependency Graph

```text
process-metrics-baseline ─────────────────────────────────────────────────────┐
bolt-execution-spike ──► bolt-execution-runner ──► bolt-execution-scheduler ──┤
          │                        │                                          │
          └───────────────┬────────┘                                          │
human-interface-autonomy ─┴──────► human-interface-questions ─────────────────┤
git-model-branches ──► git-model-integration ──► git-model-migration ─────────┤
                                                                              ▼
                                   methodology-docs-skills ──► methodology-docs-guide ──► process-metrics-report
```

Waves with `max_parallel_bolts: 5`:

1. process-metrics-baseline, bolt-execution-spike, human-interface-autonomy, git-model-branches
2. bolt-execution-runner, git-model-integration
3. bolt-execution-scheduler, human-interface-questions, git-model-migration
4. methodology-docs-skills
5. methodology-docs-guide
6. process-metrics-report

## Notes

- Construction of this intent runs on the current tooling (old `aidlc-git` bolt branches, Orca practice); the new
  model applies to intents started after `methodology-docs-skills`. Inception already runs without an inception branch.
- Shared files between concurrent bolts (`integrations/specsmd/package.json` bin entries, `integrations/specsmd/bin/`
  launchers) are owned by the first bolt that adds a CLI (`process-metrics-baseline` for `aidlc-metrics`,
  `bolt-execution-runner` for `aidlc-run`); the second one integrates after it and resolves the one-line conflict on the
  topic branch.
