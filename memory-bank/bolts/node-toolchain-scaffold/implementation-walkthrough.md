---
stage: implement
bolt: node-toolchain-scaffold
created: 2026-10-05T16:40:00Z
---

## Implementation Walkthrough: node-toolchain

### Summary

The TypeScript workspace `integrations/specsmd`, the root npm files, three POSIX launchers and ten shared modules were
created. Tests were written first from the acceptance criteria and edge cases, observed failing (modules absent), and
the modules were then implemented until green.

### Structure Overview

Root `package.json` declares the workspace and the two script dependencies of the upstream scripts. The workspace holds
strict compiler, lint, format and test configuration. `src/shared/` contains the shared modules with co-located tests.
Empty `src/{vendor,gate/ledger,gate/tests,gate/loop,hook,schema}/` directories carry `.gitkeep` files for later bolts.

### Completed Work

- [x] `package.json`, `package-lock.json`, `.npmrc`, `.gitignore` - root workspace, engine enforcement, ignored build output
- [x] `integrations/specsmd/package.json` - private ESM package, three `bin` entries, `yaml` as the only runtime dependency, check scripts
- [x] `integrations/specsmd/tsconfig.json`, `tsconfig.build.json` - strict type check including tests; build without tests
- [x] `integrations/specsmd/eslint.config.js`, `.prettierrc.json`, `vitest.config.ts` - strict-type-checked lint, default formatting, coverage thresholds
- [x] `integrations/specsmd/bin/aidlc-{sync,gate,hook}` - launchers resolving the work tree root and starting `dist/bin/<name>.js`
- [x] `src/shared/cli.ts` - sub-command dispatch, option parsing, JSON result object, help, usage errors
- [x] `src/shared/exit-codes.ts`, `errors.ts` - exit code tables and typed errors
- [x] `src/shared/log.ts` - stderr logger with level resolution
- [x] `src/shared/exec.ts` - subprocess execution without a shell
- [x] `src/shared/git.ts` - git wrappers including tree id computation with a temporary index
- [x] `src/shared/fs-atomic.ts` - atomic file write and directory lock
- [x] `src/shared/frontmatter.ts` - frontmatter document with byte-preserving round trip
- [x] `src/shared/hash.ts`, `glob.ts` - hashing and glob matching
- [x] `src/shared/test-helpers.ts` - test-only helpers, excluded from build and coverage
- [x] `integrations/specsmd/testdata/node-toolchain-scaffold/memory-bank/**` - fixture for the completion script smoke test

### Key Decisions

- **Separate build configuration**: `tsconfig.build.json` excludes tests and helpers so `dist/` holds only product code (coordinator decision, recorded in the construction log).
- **`tsconfig.json` without `rootDir`**: lets later bolts type-check tests placed outside `src/`; the build configuration sets `rootDir`.
- **Root `check` is conditional**: the vendoring verification runs only when the sync entry point exists in `dist/` (coordinator decision).
- **Lock creation by hard link**: the lock record is written to a private file and linked into place, so a lock never appears empty to another process.
- **Tree id by hashing bytes**: `writeTreeOfPaths` hashes files without content filters and fills a temporary index, so line-ending attributes cannot change the result.
- **Hook fallback**: without `dist/`, `aidlc-hook` denies only write tools and only while a non-complete verified bolt state exists; other tools stay allowed so the install command can run.
- **Repeatable options**: an option taking several values is given as a repeated flag; variadic values after one flag are not supported.

### Deviations from Plan

`tsconfig.json` has no `rootDir` (the plan listed it); the build configuration carries it. The hook fallback denies write
tools without evaluating guarded globs because only `sh`, `ls` and `grep` are available there.

### Dependencies Added

- [x] `fs-extra`, `js-yaml` (root) - dependencies of the upstream scripts
- [x] `yaml` - frontmatter parsing
- [x] `typescript`, `@types/node`, `eslint`, `@eslint/js`, `typescript-eslint`, `prettier`, `vitest` 3.x, `@vitest/coverage-v8` 3.x, `fast-check` - toolchain

### Developer Notes

`vitest` 4 and later require Node 22, so version 3 is pinned for the Node 20.19 baseline; `npm audit` reports a moderate
advisory in the dev-only mock helper of vitest 3 that is only fixed in vitest 5. `bolt-complete.cjs` accepts only bolts
in `in-progress`; its `--last-stage` argument is ignored upstream.
