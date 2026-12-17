---
stage: plan
bolt: verification-gates-ledger
created: 2026-10-05T16:55:00Z
---

## Implementation Plan: verification-gates (ledger bolt)

### Objective

Implement the findings ledger library of `aidlc-gate` as pure, deterministic TypeScript modules under
`integrations/specsmd/src/gate/ledger/` plus three published JSON Schemas. The CLI wiring (`aidlc-gate ingest`,
`tally`, `render`, ...) belongs to `verification-gates-loop-control`; this bolt exposes library APIs only.

### Deliverables

- `src/schema/findings.schema.json` (`aidlc-findings/v1`), `verdict.schema.json` (`aidlc-verdict/v1`),
  `ledger.schema.json` (`aidlc-findings-ledger/v1`).
- `src/gate/ledger/`:
  - `types.ts` - types of report, finding, verdict, ledger; severity and role orderings.
  - `shape.ts` - small declarative shape checker (type, enum, range, pattern, defaults, unknown-field dropping) with
    JSON-pointer issues; used by all validators.
  - `canonical.ts` - canonical JSON (sorted keys, 2-space indent, final newline); atomic read/write of the ledger file.
  - `validate.ts` - `parseJsonText` (error with byte offset), `validateReport`, `validateVerdict`, `validateLedger`.
  - `fingerprint.ts` - `normalizeSnippet`, `fingerprintOf`, `findingId`, `groupOf`, `dedupeFindings`, `baselineStates`.
  - `ledger.ts` - `createLedger`, `applyReports`, `applyVerdicts` (via `triage.ts`), `markFixed`, `markNotReproduced`,
    `linkTests`, `accept`, `recordDecision`, `loadBearingSet`, `evaluateLoadBearing`.
  - `triage.ts` - `triagePlan`, `tally`, `readVerdicts`.
  - `render.ts` - `renderReviewFindings`.
  - `errors.ts` - typed errors (`LedgerCorruptError`, `TransitionError`, `InvalidInputError` mapped to exit codes 1 / 2 / 7).
- Tests co-located (`*.test.ts`), including `fast-check` property tests; a test-only helper with a JSON Schema subset
  evaluator (no `ajv`, design D6) used to prove that the schema files and the TS validators agree.
- `testdata/verification-gates-ledger/`: report, verdict and ledger fixtures; golden `review-findings` files
  (updated only with `UPDATE_GOLDEN=1`).
- `implementation-walkthrough.md`, `test-walkthrough.md`.

### Dependencies

- `node-toolchain-scaffold`: `src/shared/{hash,fs-atomic,errors,exit-codes}`; dev tools `vitest`, `fast-check`.
- Runtime dependencies: none beyond Node built-ins (no new packages; `package.json` is not owned).

### Technical Approach

- All ledger functions are pure: they take a ledger value and return a new one; the clock is an explicit `now` argument
  so results are deterministic. Only `readLedger`/`writeLedger` touch the file system (atomic write, canonical JSON).
- Validation is two layers: a structural layer that is exactly expressible in JSON Schema (agreement-tested) and a
  context layer (bolt criteria for `ac_verdicts`, file existence, line ranges, snippet at cited lines, round/bolt match).
- Fingerprints follow design 8.2 literally (`sha256(category|file|symbol|normalized_snippet)`, `f-` + 12 hex,
  group `sha256(file|symbol|normalized_snippet)[:12]`).
- Ledger rules follow design 8.3-8.4: forward-only statuses, regression records `<id>-r<round>` with `regression_of`,
  `refuted-earlier` suppression, severity lowered only, every mutation appends to `history`, rounds ingested strictly
  in order.
- Tally: majority threshold `floor(N/2)+1` over the planned lenses; a refute without evidence refs counts as
  `unverified`; latest verdict per (finding, lens) wins and superseded ones are kept in history; a missing planned
  verdict raises `InvalidInputError` naming the expected file.
- Render is a pure function of the ledger; entries are not tables, so Markdown special characters are escaped
  uniformly.

### Decisions on points the design leaves open

- Load-bearing (design 4.8): OPEN, introduced, not advisory, `verification.status = confirmed`, and one of: severity
  critical/high with confidence >= 0.7; category `ac-not-met`; category `standards-violation` with a non-empty `rule`;
  at least one linked repro test.
- Baseline state: same fingerprint seen in the previous round -> `unchanged` (`updated` when severity changed); same
  group as a previous-round fingerprint but different fingerprint -> `updated`; first sight -> `new`;
  not reported -> `absent` (non-terminal records only).
- Convergence rule (design 4.7 step 3): from round 2, a new `low`/`info` introduced finding is recorded with
  `advisory: true` and is never planned for triage. Hard exclusions are supported as a list of regex rules and recorded
  in `suppressed` as `excluded:<rule-id>`.
- `FIXED` additionally requires that none of the reporter roles failed in the round and that no reporter marked the
  finding `still-present`; `still-present` entries of `previous` refresh `last_seen_round`.
- `fix_attempts` is incremented when a finding that was load-bearing before ingest is seen again in the next round.
- Severity adjustment across a panel: the smallest lowering among the confirming verdicts is applied.
- A finding re-reported after ACCEPTED is left unchanged (no new record, no suppression entry).

### Acceptance Criteria

- [ ] findings-schema-validation: all 6 criteria and 5 edge cases of the story
- [ ] fingerprint-and-dedup: all 4 criteria and 3 edge cases
- [ ] ledger-state-machine: all 6 criteria and 4 edge cases
- [ ] triage-vote-tally: all 6 criteria and 3 edge cases
- [ ] review-findings-render: all 4 criteria and 2 edge cases
- [ ] `npm run check` passes (typecheck, lint with zero warnings, format check, tests with coverage >= 80%)
- [ ] only owned paths changed
