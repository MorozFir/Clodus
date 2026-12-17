---
id: effort-by-complexity
unit: bolt-execution
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-20T18:00:00.000Z
assigned_bolt: bolt-execution-effort-44ef99e2
implemented: true
---

# Story: effort-by-complexity

## User Story

**As a** developer running bolts through workers and role subagents
**I want** the effort of each delegated stage and role to follow the complexity of the bolt, with `medium` as the default for ordinary mechanical work
**So that** routine steps do not run at maximum effort while hard steps still get it, and the choice stays configurable

## Acceptance Criteria

- [ ] **Given** the built-in catalogue, **When** `aidlc-models resolve --stage <stage> --bolt <id> --json` runs for an ordinary stage (plan, implement, test, test-author, implementer, functional/edge-case verifier) of a bolt with complexity `low` or `medium`, **Then** the effort is `medium`; for complexity `high` it is `high`
- [ ] **Given** stages declared high by nature (`verify.security-verifier`, `verify.finding-refuter`, `construction.spike.explore`, `inception.requirements`), **When** they resolve, **Then** the effort is `high` for every complexity unless a project rule overrides it
- [ ] **Given** stages declared low (`construction.tdd.report`, `master.route`, `operations.build`, `operations.monitor`), **When** they resolve, **Then** their declared effort is kept
- [ ] **Given** `memory-bank/model-selection.yaml` with `effort_by_complexity: { low: low, medium: medium, high: high }` or a stage override `stages.<key>.effort`, **When** resolve runs, **Then** the project rule wins over the catalogue default and the result names its provenance (`effort: project` / `catalogue` / `pin`)
- [ ] **Given** an effort value the client does not support for the model, **When** resolve runs, **Then** the nearest supported value is used and reported, as for tiers today
- [ ] **Given** a bolt pin with `effort`, **When** resolve runs for that bolt, **Then** the pin wins

## Technical Notes

- Code: `integrations/specsmd/src/models/catalog/**`, `src/models/resolve/**`, `src/models/config/**` and the catalogue `.specsmd/aidlc/model-catalog.yaml` (`tier_effort` is replaced or complemented by `effort_by_complexity`).
- `.specsmd/aidlc/model-catalog.yaml` is also edited by bolt-execution-runner-44ef99e2 (`construction.worker` entry): keep that entry as the runner writes it; expect a small merge at integration.
- The pre-tool-use hook fills role effort from resolve, so roles follow automatically.

## Dependencies

### Requires
- None

### Enables
- None
