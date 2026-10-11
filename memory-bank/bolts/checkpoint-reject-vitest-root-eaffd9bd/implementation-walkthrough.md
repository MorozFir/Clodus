---
stage: implement
bolt: checkpoint-reject-vitest-root-eaffd9bd
created: 2026-10-09T20:07:30Z
---

## Implementation Walkthrough: checkpoint-reject

### Summary

`vitest.config.ts` at the repository root (commit f0ee217, this file only) limits test collection to the workspace
package and carries the coverage options of that package.

### Structure Overview

- `test.projects: ["integrations/specsmd"]`: the project keeps `integrations/specsmd/vitest.config.ts` (include
  `src/**/*.test.ts`, `test/**/*.test.ts`, exclude, timeouts).
- `test.coverage`: provider v8; include `integrations/specsmd/src/**/*.ts`; exclude tests, test helpers and
  `src/bin/**`; reporters text-summary, text, lcov; thresholds lines 80, statements 80, functions 80, branches 75.

### Completed Work

- Prettier clean. The root has no eslint configuration (the package lint covers `integrations/specsmd` only);
  unchanged.

### Key Decisions

- Root configuration instead of new profile commands, so loop snapshots taken at `init` stay valid.
- The commit contains only `vitest.config.ts`, so it can be cherry-picked into the work branch of
  `checkpoint-reject-gate-eaffd9bd` without touching its locked test files.

### Deviations from Plan

- None.
