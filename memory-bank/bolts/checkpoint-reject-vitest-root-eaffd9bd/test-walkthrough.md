---
stage: test
bolt: checkpoint-reject-vitest-root-eaffd9bd
created: 2026-10-09T20:15:25Z
---

## Test Walkthrough: checkpoint-reject

### Results

| Criterion | Command (from the repository root unless noted) | Result |
|-----------|-------------------------------------------------|--------|
| AC-1 | `npx vitest run --reporter=json --outputFile=<f>` | exit 0; 2073 of 2073 passed; 96 files, all under `integrations/specsmd/`, none under `memory-bank/`; 135 s |
| AC-2 | `npx vitest run --coverage --coverage.reporter=lcov --coverage.reportsDirectory=<d>` | exit 0; 94 `SF` records, all `integrations/specsmd/src/...`; 142 s |
| AC-3 | `npm test -w integrations/specsmd` | exit 0; 96 files, 2073 passed; lines 95.54 %; 127 s |
| AC-4 | review of `vitest.config.ts` | coverage include, exclude, reporters and thresholds equal the package values with the `integrations/specsmd/` prefix; EN then RU comments |

### Notes

- Before this bolt the same AC-1 command collected 27 files under `memory-bank/` that do not load (green report
  `verification/gates/green-0-3.json` of `checkpoint-reject-gate-eaffd9bd`).
- Machine load average was about 20 during the runs; each full run takes 100-145 s, above the former fixed 120 s step
  timeout.
