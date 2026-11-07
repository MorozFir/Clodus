---
stage: plan
bolt: supply-chain-notices-6d7e2dab
created: 2026-11-07T18:17:10Z
---

## Implementation Plan: supply-chain

### Objective
Record pinned ECC provenance for the adoption program and correct repository documentation under FR-15 and FR-16.

### Deliverables
- Extend `.claude/THIRD_PARTY_NOTICES.md` to the adoption program; record ECC commit `b38be6a7f6350964d59328b52f0624e1d1d552d1`, its verified upstream MIT license and copyright, and prohibit adapting community skills until their individual upstream licenses are read.
- Correct mirrored verification configuration documentation and bilingual verification configuration comments to describe existing Go and TypeScript modules and actual profile selection.
- Correct statements in `memory-bank/standards/` that present planned CI or mockery usage as implemented.
- Record implementation and validation walkthroughs with actual evidence.

### Dependencies
- Read the ECC LICENSE at the exact pinned commit before recording its terms or adapting any text.
- Existing prerequisite bolts listed in bolt frontmatter are integrated; do not repeat their reviews.
- Coordinator approval is required at each simple-construction stage checkpoint.

### Technical Approach
Limit changes to declared owned paths and this bolt's lifecycle artifacts. Inspect profile detection code and current repository files to support corrected statements. Preserve existing notices and license texts; add ECC provenance without adapting skills in this bolt. Keep English/Russian documentation equivalent. Distinguish planned CI enforcement and generated mocks from existing local checks without changing runtime configuration or suite definitions.

### Acceptance Criteria
- [x] ECC commit, upstream MIT terms and copyright are recorded accurately.
- [x] Notices cover the adoption program and explicitly gate community adaptations on reading their upstream licenses.
- [x] Both verification documents and verification configuration comments acknowledge the existing go.mod and describe actual profile selection.
- [x] Standards describe CI and mockery as planned wherever applicable.
- [x] Changes remain within owned paths; mirrored prose and bilingual comments agree.
- [x] Build, typecheck, lint, full format:check and relevant documentation checks pass, subject to the shared test-run lock.

### Validation
Use focused repository inspection and deterministic content assertions for documentation acceptance criteria. Run existing project checks through the shared lock mechanism; do not add synthetic unit tests for prose changes. Record commands, outcomes and any baseline failures truthfully. Stage 2 and Stage 3 each require coordinator checkpoint approval before advancing.
