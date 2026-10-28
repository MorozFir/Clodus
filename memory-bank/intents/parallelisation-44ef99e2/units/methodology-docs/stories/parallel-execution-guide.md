---
id: parallel-execution-guide
unit: methodology-docs
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: methodology-docs-guide-44ef99e2
implemented: true
---

# Story: parallel-execution-guide

## User Story

**As a** developer who runs or reviews an intent
**I want** bilingual pages on parallel execution, the human interface, their settings and the process metrics
**So that** I can choose a backend, limits and an autonomy level, answer questions in one place and measure the process
without reading the code or personal notes

## Acceptance Criteria

- [ ] **Given** the docs tree, **When** it is listed, **Then** `docs/en/execution/guide.md`,
  `docs/en/execution/human-interface.md`, `docs/en/execution/configuration.md`, `docs/en/metrics/guide.md` and the same
  four paths under `docs/ru/` exist, and for each en/ru pair the sequence of heading levels, the number of headings, the
  number of tables with their row counts and the number of code blocks are equal (Russian text, identical content)
- [ ] **Given** `execution/guide.md`, **When** a reviewer reads it, **Then** it has sections for: the three backends
  `orca`, `subagent`, `session`; the selection order (intent setting -> project setting -> `orca` when the probe succeeds
  -> `subagent`; `session` only when set; forced `orca` with Orca unreachable refused with exit 3) and the rule recorded
  in the run record; the decision table of `bolt-execution/backend-decision-rules` with every rule and its reason; the
  loop `aidlc-run plan/next/start/state/finish/cleanup` with the example "two independent bolts + one dependent bolt";
  `owned_paths` overlap; the permission profile and escalation; Orca binary resolution (`ORCA_CLI_COMMAND`, `orca-ide`);
  resume after a coordinator restart
- [ ] **Given** `execution/human-interface.md`, **When** a reviewer reads it, **Then** it describes: the coordinator
  terminal as the only place of questions; `aidlc-run ask`, `inbox`, `answer`; delivery under `orca` (reply plus wake of
  an idle worker) and under `subagent` (`needs-decision` result, resume with context); the event log
  `memory-bank/intents/<intent-id>/events.jsonl`; the notification of a pending answer; replay after restart; the levels
  `supervised`, `assisted`, `autonomous` as a table of level x decision kind (checkpoint, disposition, procedural,
  push-mr, spec-wrong, abort, scope) equal to the answers of `aidlc-run decide-allowed`; `memory-bank/autonomy.yaml`,
  the intent override `autonomy:`, `aidlc-run autonomy get/set`; the decision record (`decided-by`, level, rule); the
  human-only guard for workers
- [ ] **Given** `execution/configuration.md`, **When** it is compared with the loaders, **Then** it lists every key of
  `memory-bank/execution.yaml` (backend preference, `max_parallel_bolts`, verifiers per bolt, refuters, memory threshold,
  test concurrency) and of `memory-bank/autonomy.yaml` with type, default and effect, and every documented default equals
  the loader default (`max_parallel_bolts: 5`)
- [ ] **Given** `metrics/guide.md`, **When** a reviewer reads it, **Then** it documents `aidlc-metrics intent <id>`,
  `aidlc-metrics range <from>..<to>` and `aidlc-metrics report` with `--intent` (repeatable), `--baseline`, `--targets`,
  `--out`, `--json`; the metric list with unit and source; the status `ok | unavailable` with its reason; the baseline and
  comparison reports stored under `memory-bank/intents/<intent-id>/metrics/`; and the exit codes as printed by the CLI
- [ ] **Given** the existing pages, **When** they are read, **Then** `docs/{en,ru}/model-selection/guide.md` section 7
  describes stage delegation as reconciled by `bolt-execution/stage-delegation-reconcile` without contradicting the
  runner, `docs/{en,ru}/aidlc/methodology.md` section 7 and `docs/{en,ru}/verification/loop.md` link the execution
  guide, and the Documentation sections of `README.md` and `README.ru.md` link the four new pages
- [ ] **Given** every command, option and exit code in the new and changed pages, **When** it is compared with the
  `--help` output of `aidlc-run` and `aidlc-metrics`, **Then** each exists there with the same name and meaning
- [ ] **Given** the new and changed pages, **When** they are searched case-sensitively for `\bClaude\b`, `\bLLM\b`,
  `\bAI\b` outside `AI-DLC`, `assistant` and `[Gg]enerated (by|with)`, **Then** there is no match (CLAUDE.md section 1);
  the `subagent` backend is described in neutral terms as a native delegated run of the client in its own worktree,
  named only by the executor kind `subagent` and the client id `claude-code`, as in `docs/en/model-selection/guide.md:138`

## Technical Notes

- New: `docs/{en,ru}/execution/{guide,human-interface,configuration}.md`, `docs/{en,ru}/metrics/guide.md`.
- Changed: `docs/{en,ru}/model-selection/guide.md:338-463` (section 7), `docs/{en,ru}/aidlc/methodology.md:184-222`
  (section 7), `docs/{en,ru}/verification/loop.md` (related documents), `README.md:93-131` and the same section of
  `README.ru.md`.
- Page structure follows the existing guides: Purpose, Components, Concepts, configuration, usage example, operational
  notes, troubleshooting, related documents (CLAUDE.md section 6).
- The decision table, defaults, decision-kind matrix and metric list are copied from the implemented CLIs and the spike
  report of `bolt-execution`, not from this story.
- `aidlc-metrics` has no documentation story in `process-metrics`; this story covers it.

## Dependencies

### Requires
- coordinator-loop-skill
- bolt-execution/backend-decision-rules, bolt-runner-contract, backend-selection, orca-binary-resolution,
  worker-permission-profile, stage-delegation-reconcile, bolt-dag-plan, owned-paths-overlap, execution-limits,
  loop-state-resume
- human-interface/autonomy-level-setting, decision-kind-rules, decision-record, worker-human-only-guard,
  question-event-log, coordinator-inbox, orca-question-bridge, subagent-needs-decision, pending-question-notification
- process-metrics/git-process-metrics, execution-question-metrics, baseline-report

### Enables
- memory-practice-pointers
- process-metrics/comparison-report

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| A Should requirement not delivered (`execution-limits`, `pending-question-notification`) | Page states the current behavior and omits the missing key; no undocumented key is described |
| Spike shows nested subagents unavailable | Guide states that the coordinator runs the verification roles of a `subagent` bolt, with the spike evidence |
| Option of `aidlc-metrics report` changes in `comparison-report` | Page follows the final `--help`; the change is noted in the bolt artifacts |
| Russian term without an established translation (backend, worktree) | English term kept in code font, explained once |

## Out of Scope

- Git model and migration pages (git-model-guide)
- Personal memory files (memory-practice-pointers)
- Code of the CLIs
