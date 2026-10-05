---
stage: plan
bolt: node-toolchain-scaffold
created: 2026-10-05T14:30:00Z
---

## Implementation Plan: node-toolchain

### Objective

Create the TypeScript workspace `integrations/specsmd`, the root npm files, the three POSIX launchers and the shared
CLI modules (`src/shared/**`) that every later code bolt builds on. Make `fs-extra` and `js-yaml` resolvable from
`.specsmd/aidlc/scripts/` without editing upstream files.

### Deliverables

- Root `package.json` (private, `workspaces`, `engines >=20.19`, `prepare`, `check`, `dependencies` `fs-extra` `^11.1.1`
  and `js-yaml` `^4.1.0` = ranges of `specsmd@0.1.74`), `package-lock.json`, `.npmrc` (`engine-strict=true`),
  `.gitignore` entries (`node_modules/`, `integrations/specsmd/dist/`, `.aidlc-sync/`).
- `integrations/specsmd/{package.json,tsconfig.json,eslint.config.js,vitest.config.ts,.prettierrc.json}`.
- `integrations/specsmd/bin/aidlc-{sync,gate,hook}` (POSIX `sh`).
- Empty `src/{vendor,gate/ledger,gate/tests,gate/loop,hook,schema}/` with `.gitkeep`.
- `src/shared/`: `cli`, `exit-codes`, `log`, `errors`, `exec`, `git`, `fs-atomic`, `frontmatter`, `hash`, `glob`
  (+ `*.test.ts`, `upstream-scripts.test.ts`, a test-only helper).
- `integrations/specsmd/testdata/node-toolchain-scaffold/` fixtures (memory-bank fixture for the `bolt-complete.cjs`
  smoke test, non-UTF-8 sample, frontmatter samples).
- `implementation-walkthrough.md`, `test-walkthrough.md`.

### Dependencies

- npm registry: `typescript`, `@types/node`, `eslint`, `typescript-eslint`, `prettier`, `vitest`, `@vitest/coverage-v8`,
  `fast-check` (dev); `yaml` (only runtime dependency of the workspace); `fs-extra`, `js-yaml` (root).
- `git` >= 2.30 and `sh` on PATH (git/exec/launcher tests use temporary repositories; no network at test time).

### Technical Approach

- Config files exactly as design 2.1: `tsconfig` strict + `noUncheckedIndexedAccess` + `exactOptionalPropertyTypes` +
  `NodeNext` + `ES2022` + `verbatimModuleSyntax`, `rootDir src`, `outDir dist`, tests excluded from the build
  (`tsconfig.build.json` is not allowed: not an owned path, so tests are excluded in `tsconfig.json` via a build-only
  `exclude` and type-checked by `typecheck` with `tsc --noEmit -p tsconfig.json` over a `include` that covers tests;
  resolved in the implement stage and recorded in the walkthrough).
- Root `check` = workspace `check`, then `aidlc-sync verify` only when `dist/bin/aidlc-sync.js` exists (it is added by
  bolt `specsmd-vendoring-sync-cli`, which does not own `package.json`).
- Shared module contracts (all comments bilingual, no agent wording):
  - `exit-codes`: `EXIT_OK/ERROR/USAGE`, `SYNC_EXIT` (design 3.7), `GATE_EXIT` (design 7.3).
  - `errors`: `AidlcError {code, exitCode, cause}`; subclasses `UsageError(2)`, `ExecError`, `ExecTimeoutError`,
    `GitError`, `LockError`, `LockTimeoutError`, `FrontmatterError {file,line}`, `EncodingError`, `GlobSyntaxError`;
    `exitCodeOf(error)`.
  - `log`: stderr-only logger, levels `debug|info|warn|error`, `resolveLogLevel(--log-level, AIDLC_LOG_LEVEL)`, default `warn`.
  - `cli`: `runCli(spec, argv, io)`; nested sub-commands, `parseArgs`-based options, `--json`, `--help`, `--log-level`;
    unknown option / missing value / unknown command -> usage on stderr, exit 2; handler outcome
    `{exitCode, result, text}`; `--json` prints a single result object with `ok` and `exit_code`; errors map to
    `ok:false` on stdout and details on stderr.
  - `exec`: `spawn` without shell, process group kill on timeout, `ExecResult {argv,status,signal,stdout,stderr,
    stdoutBytes,durationMs}`; non-zero status is a result, spawn failure and timeout are typed errors.
  - `git`: `revParse`, `showToplevel`, `diffNameOnly`, `diffUnified0`, `mergeFile`, `hashObject`,
    `writeTreeOfPaths` (hash-object `--no-filters` + `update-index --index-info` in a temporary `GIT_INDEX_FILE`),
    `isClean`.
  - `fs-atomic`: `writeAtomic` (`*.tmp` in the same directory, fsync, rename, cleanup), `withLock` (`<dir>/.lock`,
    JSON `{pid, createdAt, token}`, `O_EXCL`, stale = dead pid or older than `staleAfterMs`, bounded wait).
  - `frontmatter`: `yaml` Document based; original header bytes are kept until a field is changed; body bytes untouched.
  - `hash`: `sha256Hex`, `sha256File`, `shortId`, `sha256Parts`.
  - `glob`: brace expansion + regex compile; `**` crosses segments, `*`/`?` do not; dotfiles match.
- Test-first: for every module the test file is written from the acceptance criteria and edge cases, executed against
  a stub that throws `not implemented` (red, observed), then the module is implemented (green).
  Real-process tests (SIGKILL during `writeAtomic`, two-process lock) run the transpiled modules in a child process.

### Acceptance Criteria

- [ ] `npm ci` at the root exits 0 and builds `integrations/specsmd/dist/`
- [ ] `npm run check` (workspace) passes: typecheck, lint with zero warnings, format check, vitest with coverage > 80% for `src/shared`
- [ ] Workspace `package.json` is private, `type: module`, has the three `bin` entries, `yaml` as the only runtime dependency
- [ ] Implicit `any` and unchecked index access fail `npm run typecheck` (verified by a negative test)
- [ ] `.gitignore` ignores `node_modules/`, `integrations/specsmd/dist/`, `.aidlc-sync/`
- [ ] `status-integrity.cjs` runs without module resolution errors; root `dependencies` carry the upstream ranges; `bolt-complete.cjs` smoke test passes
- [ ] All `shared-cli-primitives` acceptance criteria and edge cases covered by named tests
- [ ] Launchers: missing `dist` -> message on stderr, exit 5 (`aidlc-hook`: fail-closed placeholder per design 2.2/6.5)
- [ ] Only owned paths are changed
