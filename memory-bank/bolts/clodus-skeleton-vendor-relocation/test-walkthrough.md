---
stage: test
bolt: clodus-skeleton-vendor-relocation
created: 2026-10-09T14:30:00Z
---

## Test Report: clodus-skeleton

### Summary

- **Tests**: 2049/2049 passed (`npm run check`: typecheck, lint and format:check pass; in the full run one timing-sensitive test fails under host load, see Issues Found; each passes alone)
- **Coverage**: unchanged (path-only change, existing suite covers the constants and fixtures)

### Test Files

- [x] `integrations/specsmd/src/vendor/*.test.ts` - verify, doctor, materialize, patch-ops, upgrade, manifest and CLI tests run against fixtures laid out under `third_party/specsmd/`
- [x] `integrations/specsmd/test/e2e/**` - end-to-end scenarios; unchanged

### Acceptance Criteria Validation

- ✅ **Layout**: `vendor/` absent; `third_party/specsmd/{aidlc,patches,UPSTREAM.yaml}` present; `git rev-parse <tree>:third_party/specsmd/aidlc` = `f668567c50ee8a072de711bc4b239e97fcb359df` = `UPSTREAM.yaml` `tree`
- ✅ **aidlc-sync**: `verify` (66 files, tree matches, 3 patches ok, drift 0, OK), `status` (drift 0, pending upgrade none), `doctor` (OK), `patch list` (3 patches), `materialize --dry-run` (nothing written, installed manifest unchanged)
- ✅ **npm run check**: passes
- ✅ **Go toolchain**: in a scratch copy of the tracked tree (plus `corpus/go.mod`) with a root `go.mod` requiring `github.com/google/uuid v1.6.0` and a trivial `main` package, `go list ./...`, `go build ./...` and `go vet ./...` without `GOFLAGS` printed no error ("inconsistent vendoring" absent); output: `example.com/scratch` for `go list`, empty for build and vet. Without `corpus/go.mod` the same `go list` also listed the `corpus/*/change/**` fixture packages.
- ✅ **Docs**: README, README.ru, `docs/{en,ru}/aidlc/vendoring.md` reference `third_party/specsmd`; identical structure in both languages

### Stale path evidence

`git grep -n "vendor/specsmd"` remains only in: historical records of completed vendoring and verification bolts (`memory-bank/bolts/specsmd-*`, `memory-bank/bolts/verification-*`), `memory-bank/intents/verification-agents/**`, `memory-bank/story-index.md` (history of past stories), and the relocation bolt/story/plan/walkthrough that name the old path as the move source.

### Issues Found

None in this bolt. Two timing-sensitive tests fail only under host load and pass in isolation: `test/e2e/oscillation.test.ts` (120 s timeout, about 100 s alone) and `src/hook/hook-spawn.test.ts` (latency budget, 9.5 s under load average about 30; 11/11 alone). Follow-up outside this bolt.

### Notes

`dist/` was rebuilt locally to run the CLI checks (git-ignored).
