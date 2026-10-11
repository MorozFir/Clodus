---
stage: plan
bolt: upstream-relock-docs
created: 2026-10-11T23:54:00Z
---

## Implementation Plan: upstream-relock

### Objective

Describe the upstream form of `aidlc-gate lock` (merged in bolt `upstream-relock-lock-kind`) in the verification guide,
English and Russian, with identical content (FR-4, story `document-upstream-relock`).

### Deliverables

- `docs/en/verification/loop.md`: `upstream` row in the lock table of section 7; new subsection 7.4 (when to use,
  procedure, acceptance rules, epoch entry fields, refusals, human-only form, known limitations); `lock --upstream` in the
  human-only command list of section 12.
- `docs/ru/verification/loop.md`: the same changes in Russian.

### Dependencies

- Bolt `upstream-relock-lock-kind` (merged): behaviour source - `integrations/specsmd/src/gate/tests/lock.ts`
  (`createUpstreamLock`, `existedBefore`), `integrations/specsmd/src/gate/loop/commands-gates.ts` (`runUpstreamLock`,
  `resolveCommit`), `integrations/specsmd/src/hook/bash-rules.ts` (`humanOnlyCommand`), `review-findings.md` (deferred
  findings f-56876a0d3753, f-ae9b3272607e, f-306bd61451fd, f-a59011846bc5, f-b7a4f18dfea2, f-dc3d9e45f0e9,
  f-f14d09fc637a).

### Technical Approach

Describe only behaviour present in the merged code; keep the section short; mirror structure and tables in both files.

### Acceptance Criteria

- [ ] Both files describe the procedure, the acceptance rules and the human-only form with identical content.
- [ ] Known limitations list the deferred findings.
- [ ] No files outside the owned paths and the bolt records change.
