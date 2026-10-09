---
id: go-module-scaffold
unit: clodus-skeleton
intent: researcher-agent
status: complete
priority: must
created: 2026-10-09T12:40:00.000Z
assigned_bolt: clodus-skeleton-foundation
implemented: true
---

# Story: go-module-scaffold

## User Story

**As a** developer of clodus modules
**I want** a Go module with the `clodus` binary, cobra root command, fx composition and enforced lint/test tooling
**So that** every module bolt adds code without touching entry points or tooling

## Acceptance Criteria

- [ ] **Given** a clean clone with the Go version from tech-stack, **When** `make check` runs, **Then** `go vet`, `golangci-lint run` (zero issues) and `go test ./...` pass
- [ ] **Given** the built binary, **When** `clodus version --json` runs, **Then** it prints module version, commit and Go version as JSON and exits 0
- [ ] **Given** an fx module that provides a cobra command through the documented group tag, **When** the binary starts, **Then** the command is available under its group without edits to `cmd/clodus` or `internal/cli`
- [ ] **Given** an unknown subcommand, **When** it is invoked, **Then** the binary prints usage to stderr and exits with the usage exit code

## Technical Notes

- Layout per system-architecture: `cmd/clodus/main.go`, `internal/app` (fx wiring), `internal/cli` (cobra root).
- Pin tool versions in `Makefile`; module path decided in plan stage.

## Dependencies

### Requires
- None

### Enables
- mcp-stdio-server
- config-and-credentials
- audit-log-and-state

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| `go.mod` at root next to `package.json` | both toolchains coexist; npm workspace ignores Go files |
