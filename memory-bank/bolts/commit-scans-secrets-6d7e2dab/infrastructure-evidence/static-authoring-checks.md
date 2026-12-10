# Static test-authoring checks

These checks ran after supported reinitialization and the creation of the declared sentinel-only stubs, catalog data and catalog tests. No acceptance tests, Vitest discovery, Go tests or native selfchecks were executed during this authoring continuation. Absolute run timestamps were not captured.

## Formatting Go files

Command from repository root:

```sh
gofmt -w internal/research/guard/catalog.go internal/research/guard/catalog_test.go
```

Exit status 0; no stdout. This formats source and does not compile or execute Go tests.

## Final build

```sh
npm run build -w integrations/specsmd
```

Session `73562`, initial chunk `9b2cb3`, completion chunk `44aa70`, exit status 0.

```text
> @clodus/specsmd-integration@0.0.0 build
> tsc -p tsconfig.build.json
```

This also provides the built hook prerequisite for later real-commit acceptance tests; it is not acceptance execution evidence.

## Final typecheck

```sh
npm run typecheck -w integrations/specsmd
```

Session `45043`, initial chunk `0abd0d`, completion chunk `fbb9e6`, exit status 0.

```text
> @clodus/specsmd-integration@0.0.0 typecheck
> tsc --noEmit -p tsconfig.json
```

## Final focused lint

Working directory: `integrations/specsmd`.

```sh
node ../../node_modules/eslint/bin/eslint.js src/hook/git-hook-secrets.test.ts src/hook/scans/secret-rules.ts src/hook/scans/secret-rules.test.ts src/hook/scans/mixed-test-harness.js src/hook/scans/mixed-test-helpers.js src/hook/scans/mixed-test-harness.test.ts --max-warnings 0
```

Session `67047`, initial chunk `4cf972`, completion chunk `ec978d`, exit status 0; stdout empty.

Earlier focused lint attempts reported unused stub parameters and then meaningless void expressions. The final stubs expose typed public overload declarations and parameterless throwing bodies. No scanner implementation was added to resolve lint.

## Final targeted formatting check

Command from repository root:

```sh
node node_modules/prettier/bin/prettier.cjs --check integrations/specsmd/src/hook/git-hook-secrets.test.ts integrations/specsmd/src/hook/scans/secret-rules.ts integrations/specsmd/src/hook/scans/secret-rules.test.ts integrations/specsmd/src/hook/scans/mixed-test-harness.js integrations/specsmd/src/hook/scans/mixed-test-helpers.js integrations/specsmd/src/hook/scans/mixed-test-harness.test.ts
```

Session `16625`, initial chunk `bf0453`, completion chunk `4ccb2a`, exit status 0.

```text
Checking formatting...
All matched files use Prettier code style!
```

The final shared-fixture JSON additions are data-only Unicode case-fold compatibility fixtures. They do not alter the TypeScript source checked above. Acceptance execution and red classification remain pending the coordinator's execution window. The new native-Go failure-message conversion regression has not run; earlier native selfcheck evidence predates it.
