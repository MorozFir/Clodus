---
stage: plan
bolt: checkpoint-reject-vitest-root-eaffd9bd
created: 2026-10-09T20:02:08Z
---

## Implementation Plan: checkpoint-reject

### Objective

Fix the `ts` profile commands run by `aidlc-gate` from the repository root (FR-7, story `root-vitest-config`).

### Deliverables

- `vitest.config.ts` at the repository root: `test.projects: ["integrations/specsmd"]`; root-level `coverage` with the
  package include, exclude, reporters and thresholds prefixed by `integrations/specsmd/`.

### Dependencies

- None. After integration into `fix/gate-checkpoint-reject`, the commit that adds only `vitest.config.ts` is
  cherry-picked into the work branch of `checkpoint-reject-gate-eaffd9bd` (the file is outside its test globs, so the
  lock is unaffected), then that bolt resumes and runs green.

### Technical Approach

- Project mode of vitest 3.2: the project keeps its own `include`, `exclude` and timeouts; coverage options are read
  from the root configuration only.
- No change of the profile commands, so loop snapshots taken at `init` stay valid.

### Acceptance Criteria

- [ ] AC-1: root test command exits 0, only `integrations/specsmd/` files collected (probe: 2073 of 2073 passed, 96
      files, 102 s)
- [ ] AC-2: root coverage command exits 0, lcov `SF` paths `integrations/specsmd/src/...` (probe: 94 files, 112 s)
- [ ] AC-3: `npm test -w integrations/specsmd` unchanged
- [ ] AC-4: coverage options equal the package ones; EN/RU comments
