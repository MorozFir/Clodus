---
id: workspace-scaffold
unit: node-toolchain
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: node-toolchain-scaffold
implemented: true
---

# Story: workspace-scaffold

## User Story

**As a** developer of the specs.md integration tooling
**I want** a strict TypeScript workspace package with build, typecheck, lint, format and test scripts
**So that** all CLI bolts start from one consistent, enforced toolchain without touching package files

## Acceptance Criteria

- [ ] **Given** a clean clone with Node >=20.19, **When** `npm ci` runs at the repository root, **Then** dependencies install, the `prepare` script builds `integrations/specsmd/dist/`, and the command exits 0
- [ ] **Given** the scaffold, **When** `npm run check` runs, **Then** typecheck, lint (zero warnings), format check and vitest with coverage run in `integrations/specsmd` and all pass
- [ ] **Given** `integrations/specsmd/package.json`, **When** it is inspected, **Then** it is private, `type: module`, declares `bin` entries `aidlc-sync`, `aidlc-gate`, `aidlc-hook` and has `yaml` as its only runtime dependency
- [ ] **Given** `tsconfig.json`, **When** a file uses an implicit `any` or an unchecked index access, **Then** `npm run typecheck` fails
- [ ] **Given** the root `.gitignore`, **When** it is inspected, **Then** `node_modules/`, `integrations/specsmd/dist/` and `.aidlc-sync/` are ignored

## Technical Notes

- Layout and file ownership exactly as in design section 1 and 2.1; pre-create empty `src/{vendor,gate/ledger,gate/tests,gate/loop,hook,schema}/` directories with `.gitkeep` so later bolts only add files.
- `tsconfig`: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `NodeNext`, `ES2022`, `verbatimModuleSyntax`, `outDir dist`.
- ESLint flat config with `typescript-eslint` `strictTypeChecked`; Prettier defaults (coding-standards).
- Placeholder `src/bin/*.ts` are NOT created here; launchers handle missing `dist` files (design 2.2).

## Dependencies

### Requires
- None

### Enables
- shared-cli-primitives
- all stories of specsmd-vendoring and verification-gates

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Node 18 or older | `npm ci` fails early on `engines` with a clear message (`engine-strict` via `.npmrc`) |
| `dist/` deleted after install | launchers print `run "npm ci" at the repository root` and exit 5 |
| Windows shell | not supported; documented as Linux/macOS only |
| Go module added later at root | no conflict: npm files coexist with `go.mod` |

## Out of Scope

- CI pipeline definition
- Go toolchain configuration
