---
stage: plan
bolt: verified-bolt-type-definition
created: 2026-10-05T14:17:00Z
---

## Implementation Plan: verified-bolt-type

### Objective

Deliver the overlay bolt type `tdd-verified-construction-bolt` (five AI-DLC stages, internal verify/fix loop,
checkpoints, gate commands), its four stage artifact templates and the data-only selection rule in `CLAUDE.md`,
exactly as specified in `memory-bank/intents/verification-agents/design.md` sections 4, 5.2 and 7.1, with the
human review decisions of `inception-log.md` (Q3 loop defaults, Q5 automatic stage 3, Q7 no discovery patch,
Q8 every code-producing unit defaults to the verified type).

### Deliverables

- `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md` — the bolt type in upstream
  format: Mandatory Output Rules, Metadata (`bolt_type`, `version`, `stages_count: 5`), Overview (when to use,
  per-bolt `verification:` override), five `### Stage N: Name` sections (Plan, Test, Implement, Verify, Report),
  loop phases, termination table, escalation options, state tracking, resume procedure, known limitations.
- `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt/`
  - `vc-01-plan-template.md` — criteria with `<story>#AC-n` / `<story>#EC-n`, scope globs, `stub_files`, planned
    traceability, properties, security surface, loop overrides.
  - `vc-02-test-plan-template.md` — the single `yaml aidlc-traceability` block of design 4.5.
  - `vc-03-implementation-notes-template.md` — files changed, decisions, deviations; no code.
  - `vc-04-verification-report-template.md` — rounds table, gate results, findings by status, lock epochs and
    amendments, residual risks, manual criteria, CP-C options.
- `CLAUDE.md` — one rule on bolt type selection (new section 7).
- `memory-bank/bolts/verified-bolt-type-definition/checks/definition.test.cjs` — executable acceptance checks
  (Node built-in `node:test`, no dependencies), written before the artifacts.

### Dependencies

- design.md 4.1-4.11, 5.2, 7.1, 7.3: contract for stage content, role names and gate command names.
- Upstream `bolt-start.md` (§2 type loading, §8 automatic validation, §10 `bolt-complete.cjs`) and `bolt-plan.md`
  (§2 step 1 `default_bolt_type`): unchanged, consumed as-is.
- Upstream bolt types `simple-construction-bolt.md`, `ddd-construction-bolt.md`: structural reference
  (sections, artifact/template/location lines, state tracking).
- No code dependency on other bolts: gate CLI, hooks and role definitions are referenced by name only.

### Technical Approach

- Test-first: the acceptance criteria and edge cases of the three stories are encoded as `node:test` checks that
  parse the type file the way upstream tooling does (regex `###\s+Stage\s+(\d+):`, Metadata YAML block), compare the
  traceability block shape with design 4.5, verify every `aidlc-gate <command>` against design 7.1 and every role
  name against design 5.2, and verify ownership of the diff. The checks are run and observed failing (files
  missing) before any artifact is written.
- Prompt style: calm imperative sentences with reasons; no stacked emphasis markers; must-never rules are stated
  as facts enforced by `aidlc-hook pre-tool-use` and the test lock, not as capitalised prohibitions (design 4.1
  item 8, R2 §1.9-1.10).
- Option lists use the upstream numbered format `N - **Option**: Description`.
- No upstream file is edited; bolt-type discovery stays data-only (Q7).

### Acceptance Criteria

- [ ] bolt-type-stages-and-checkpoints#AC-1..AC-6, EC-1..EC-3
- [ ] stage-artifact-templates#AC-1..AC-4, EC-1..EC-2
- [ ] bolt-type-selection-policy#AC-1..AC-3, EC-1..EC-2
- [ ] Only owned paths changed; checks pass (`node --test memory-bank/bolts/verified-bolt-type-definition/checks/`)

### Criteria and planned checks

| Criterion | Planned check |
|-----------|---------------|
| bolt-type-stages-and-checkpoints#AC-1 | output rules, metadata, stage headings parsed by upstream regex |
| bolt-type-stages-and-checkpoints#AC-2 | per-stage objective, numbered activities, artifacts with template paths, constraints, completion criteria, checkpoint/automatic validation |
| bolt-type-stages-and-checkpoints#AC-3 | stage 4 round procedure order, termination reason codes, escalation options |
| bolt-type-stages-and-checkpoints#AC-4 | `complete-check` precedes `bolt-complete.cjs` in stage 5 |
| bolt-type-stages-and-checkpoints#AC-5 | no stacked emphasis markers; hook enforcement referenced; reasons given |
| bolt-type-stages-and-checkpoints#AC-6 | scripted bolt-start resolution of a fixture bolt + manual dry run recorded in `test-walkthrough.md` |
| bolt-type-stages-and-checkpoints#EC-1..3 | DDD template mention in stage 1; `aidlc-gate status` resume; dashboard limitation |
| stage-artifact-templates#AC-1..4 | frontmatter and section checks per template; traceability block shape vs design 4.5; no code in vc-03 |
| stage-artifact-templates#EC-1..2 | `none` rule for missing edge cases; flat map note |
| bolt-type-selection-policy#AC-1 | exactly one CLAUDE.md line naming the verified type with the required content |
| bolt-type-selection-policy#AC-2 | fixture unit brief resolved per bolt-plan §2 step 1 to an existing type file; upstream `bolt-plan.md` honors `default_bolt_type` |
| bolt-type-selection-policy#AC-3 | Overview names when to use and the `verification:` override |
| bolt-type-selection-policy#EC-1..2 | no existing bolt switched to the new type; upstream skills unchanged in the diff |
