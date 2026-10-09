---
stage: plan
bolt: clodus-skeleton-vendor-relocation
created: 2026-10-09T13:30:00Z
---

## Implementation Plan: clodus-skeleton

### Objective
Move the pristine specs.md copy from `vendor/specsmd/` to `third_party/specsmd/` so that the Go toolchain no longer treats it as the module vendor directory.

### Deliverables
- `git mv vendor/specsmd third_party/specsmd` (history preserved; `vendor/` removed).
- Path constants and fixtures in `integrations/specsmd/src/vendor/` (`fs-ops.ts`, `manifest.ts`, `patch-ops.ts`, `test-helpers.ts` and the tests using the literal path); no changes to `src/git/**`, `src/shared/exit-codes.ts`, `package.json`.
- `third_party/specsmd/UPSTREAM.yaml` path fields (`pristine.path`, patch `file`).
- `.gitattributes`, `README.md`, `README.ru.md`, `docs/en/aidlc/vendoring.md`, `docs/ru/aidlc/vendoring.md` (identical content).
- Planning artifacts: `memory-bank/intents/researcher-agent/**`, `owned_paths` in `memory-bank/bolts/researcher-agent-integration/bolt.md`.
- `integrations/specsmd/src/shared/git.test.ts` uses `vendor/aidlc` as a synthetic fixture path; changed only if it is a real path reference.

- `memory-bank/verification-calibration/corpus/go.mod` (module `calibrationcorpus`): second Go toolchain conflict, root `go build/vet` and linters compile fixture sources under `corpus/*/change/**`; a nested module excludes the corpus, fixtures untouched (decision of 2026-10-09).

### Dependencies
- Concurrent branch `feature/git-workflow` edits `src/git/**`, `src/shared/exit-codes.ts`, `package.json`: not touched.

### Technical Approach
1. `git mv`, then replace `vendor/specsmd` with `third_party/specsmd` in the files above (word-bounded; `src/vendor/` module directory and schema id `specsmd-vendor/v1` stay).
2. Recompute nothing in the manifest except paths; verify tree id of `third_party/specsmd/aidlc` equals `UPSTREAM.yaml` tree.
3. Historical records of completed bolts and the verification-agents intent are left unchanged.
4. Verify: `npm run check`, `aidlc-sync verify|status|doctor|materialize|patch list`, `git grep` for stale paths, scratch copy with a `go.mod` requirement and `go list ./...`.

### Acceptance Criteria
- [ ] `vendor/` absent; `third_party/specsmd/{aidlc,patches,UPSTREAM.yaml}` identical content, tree id equals manifest
- [ ] `aidlc-sync` commands succeed with no drift
- [ ] `npm run check` passes
- [ ] `go list ./...` without GOFLAGS shows no "inconsistent vendoring"
- [ ] root `go list/build/vet ./...` without GOFLAGS fail neither on `vendor/` nor on the calibration corpus
- [ ] README and docs reference `third_party/specsmd` only
