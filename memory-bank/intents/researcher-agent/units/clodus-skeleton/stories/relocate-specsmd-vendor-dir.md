---
id: relocate-specsmd-vendor-dir
unit: clodus-skeleton
intent: researcher-agent
status: complete
priority: must
created: 2026-10-09T13:00:20Z
assigned_bolt: clodus-skeleton-vendor-relocation
implemented: true
---

# Story: relocate-specsmd-vendor-dir

## User Story

**As a** developer of the Go module at the repository root
**I want** the pristine specs.md copy moved from `vendor/specsmd/` to `third_party/specsmd/`
**So that** the Go toolchain does not treat it as the module vendor directory and `go` commands work without flags

## Acceptance Criteria

- [x] **Given** the repository, **When** inspected, **Then** `vendor/` does not exist and `third_party/specsmd/{aidlc,patches,UPSTREAM.yaml}` holds the same content (git tree id of `third_party/specsmd/aidlc` equals the manifest `tree`)
- [x] **Given** `aidlc-sync verify`, `status`, `doctor`, `materialize` and `patch list`, **When** run after the move, **Then** they succeed and report no drift
- [x] **Given** the TypeScript package, **When** `npm run check` runs, **Then** typecheck, lint, format and all tests pass with the new path
- [x] **Given** a root `go.mod` with at least one requirement, **When** `go list ./...` runs without `GOFLAGS`, **Then** it does not fail with "inconsistent vendoring"
- [x] **Given** a root `go.mod` with a requirement, **When** `go list ./...`, `go build ./...` and `go vet ./...` run without `GOFLAGS`, **Then** none fails because of `vendor/` or the calibration corpus
- [x] **Given** README files and `docs/{en,ru}/aidlc`, **When** inspected, **Then** they reference `third_party/specsmd` and contain no stale `vendor/specsmd` path

## Technical Notes

- Use `git mv` to keep history; one path constant in `integrations/specsmd/src/vendor/` plus fixtures and tests; `.gitattributes`.
- Historical memory-bank records of completed bolts keep the old path (they describe past state).
- `memory-bank/intents/researcher-agent` planning artifacts that name `vendor/specsmd` are updated.
- `memory-bank/verification-calibration/corpus/go.mod` makes the fixture corpus a separate Go module, so the root module does not compile `*/change/**` sources (decision of 2026-10-09).
- Bolt type overridden to `simple-construction-bolt`: mechanical path change fully covered by the existing test suite.

## Dependencies

### Requires
- None

### Enables
- go-module-scaffold

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Concurrent branch edits `integrations/specsmd/src/**` (git-workflow) | change limited to path constants, fixtures and tests to keep merges trivial |
| `aidlc-sync upgrade` state directory references old path | `doctor` reports and the state is regenerated |
