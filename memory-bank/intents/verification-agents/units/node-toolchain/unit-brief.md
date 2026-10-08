---
unit: node-toolchain
intent: verification-agents
phase: inception
status: complete
unit_type: cli
default_bolt_type: simple-construction-bolt
created: 2026-10-05T13:50:00.000Z
updated: 2026-10-08T18:04:21.000Z
---

# Unit Brief: node-toolchain

## Purpose

Provide the TypeScript workspace, build/test/lint toolchain and shared CLI primitives used by `aidlc-sync`,
`aidlc-gate` and `aidlc-hook`, and make the upstream AI-DLC scripts runnable by resolving their dependencies.

## Scope

### In Scope
- Root `package.json` (private, workspaces, engines, `prepare`, `check`), lockfile, `.gitignore` entries.
- `integrations/specsmd` package skeleton: `package.json` with all three `bin` entries, strict `tsconfig.json`,
  ESLint `strict-type-checked`, Prettier, Vitest with coverage.
- POSIX launchers `integrations/specsmd/bin/aidlc-{sync,gate,hook}` (design 2.2).
- `src/shared/**` modules (design 2.3).
- `fs-extra`, `js-yaml` at the root for `.specsmd/aidlc/scripts/*.cjs`.

### Out of Scope
- Sync, gate and hook logic (other units).
- CI pipeline configuration (operations phase).

---

## Assigned Requirements

| FR | Requirement | Priority |
|----|-------------|----------|
| FR-4 | Node toolchain and runnable upstream scripts | Must |

---

## Domain Concepts

### Key Entities
| Entity | Description | Attributes |
|--------|-------------|------------|
| Command | CLI sub-command | name, options, handler, exit code |
| ExecResult | subprocess outcome | argv, exit status, stdout, stderr, duration |
| Frontmatter document | Markdown file with YAML header | data, body bytes |

### Key Operations
| Operation | Description | Inputs | Outputs |
|-----------|-------------|--------|---------|
| runCli | parse args, dispatch, map errors to exit codes | argv | exit code, stdout JSON |
| exec | run a tool without shell | argv array, cwd, timeout | ExecResult |
| writeAtomic | crash-safe file write | path, bytes | — |
| withLock | exclusive directory lock | dir, fn | fn result |

---

## Story Summary

| Metric | Count |
|--------|-------|
| Total Stories | 3 |
| Must Have | 3 |
| Should Have | 0 |
| Could Have | 0 |

### Stories

| Story ID | Title | Priority | Status |
|----------|-------|----------|--------|
| workspace-scaffold | TypeScript workspace scaffold | Must | Complete |
| upstream-script-dependencies | Resolvable dependencies for upstream scripts | Must | Complete |
| shared-cli-primitives | Shared CLI primitives | Must | Complete |

---

## Dependencies

### Depends On
| Unit | Reason |
|------|--------|
| — | — |

### Depended By
| Unit | Reason |
|------|--------|
| specsmd-vendoring | uses shared modules and launcher |
| verification-gates | uses shared modules and launchers |

### External Dependencies
| System | Purpose | Risk |
|--------|---------|------|
| npm registry | install dev dependencies | Low |

---

## Technical Context

### Suggested Technology
TypeScript (strict), Node `>=20.19`, npm workspaces, `tsc` build to `dist/`, Vitest, ESLint, Prettier (design 2).

### Integration Points
| Integration | Type | Protocol |
|-------------|------|----------|
| `.specsmd/aidlc/scripts/*.cjs` | module resolution | Node `require` via root `node_modules` |

### Data Storage
| Data | Type | Volume | Retention |
|------|------|--------|-----------|
| none | — | — | — |

---

## Constraints

- Runtime dependency of `integrations/specsmd`: `yaml` only.
- Bilingual comments, no agent wording in code (CLAUDE.md §1, §5).
- Owns exactly the files listed in design section 1 for `node-toolchain-scaffold`.

---

## Success Criteria

### Functional
- [ ] `npm ci && npm run check` passes on a clean clone.
- [ ] Upstream scripts start without `Cannot find module`.

### Non-Functional
- [ ] Launchers start a command in < 150 ms over bare `node` startup.

### Quality
- [ ] Code coverage > 80% for `src/shared`
- [ ] All acceptance criteria met
- [ ] Code reviewed and approved

---

## Bolt Suggestions

| Bolt | Type | Stories | Objective |
|------|------|---------|-----------|
| node-toolchain-scaffold | simple-construction-bolt | workspace-scaffold, upstream-script-dependencies, shared-cli-primitives | Toolchain ready for all CLI bolts |

---

## Notes

Pre-declares `bin` entries and directory layout for all later bolts so that they never edit `package.json`.
