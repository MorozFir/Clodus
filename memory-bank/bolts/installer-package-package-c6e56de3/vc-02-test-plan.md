---
stage: test
bolt: installer-package-package-c6e56de3
created: 2026-12-16T15:00:00Z
---

# Test Plan - installer-package

## Summary

Three test files under `integrations/installer/test/cli/` with 34 test cases (table-driven cases counted one by
one), one of them a property test. A global setup (`test/cli/global-setup.ts`) builds the installer once per run:
`npm run build -w integrations/installer` (tsc), then `node integrations/installer/dist/cli/build.js` (assembly). It
never throws; it passes both step results through `provide`/`inject`, and the tests that need the build assert
`status === 0` first, so a failed or stubbed build is an assertion failure in the test. `integrations/specsmd` is not
rebuilt; its `dist/` is the tools input. Stubs compile (`npm run typecheck -w integrations/installer` passes) and
throw `NotImplementedError`.

Contracts fixed by the tests (beyond the plan's interface list):

- `buildPackage({ repoRoot, manifestPath, toolsDir, outDir })` (sync) copies `toolsDir` to `<outDir>/tools/` with its
  layout (tools at `dist/tools/bin/aidlc-*.js`), every `managed`/`seed` source to `<outDir>/templates/<target>`, the
  manifest to `<outDir>/templates/manifest.json`; it does not create overlay dirs, and it throws
  `ManifestCheckError` (with `problems`) before writing anything when the check fails.
- `checkManifest(manifest, repoRoot)` returns `{ kind: "missing-source" | "unlisted", path }[]`; a file is listed
  when an entry's `source` equals its repository-relative path; only files under `MANAGED_DIRS` are checked.
- `parseManifest(text)` throws `ManifestError` on malformed entries and on absolute or `..` paths (security surface).
- `loadManifest(path)` reads `integrations/installer/src/templates/manifest.json`.
- The bin is `package.json` `bin.clodus`; usage errors exit 2 and name the bad word on stderr.

## Tests

- `integrations/installer/test/cli/cli.test.ts` - help, unknown subcommand, `--version`, `packageVersion()`
  (`package-layout#AC-2`, `package-layout#AC-3`); runs the built bin with `node`.
- `integrations/installer/test/cli/package.test.ts` - `npm pack --dry-run --json --ignore-scripts -w
  integrations/installer` contents and the assembly layout on a fixture (`package-layout#AC-1`).
- `integrations/installer/test/cli/manifest.test.ts` - real manifest shape and completeness, parse validation, check
  and build failure on fixtures, property, project-specific exclusions (`template-manifest#AC-1..3`).
- `integrations/installer/test/cli/global-setup.ts`, `integrations/installer/test/cli/paths.ts` - build harness and
  shared paths.

## Stubs

- `integrations/installer/package.json` - package `clodus` 0.1.0, `bin.clodus = dist/cli/main.js`, `files: [dist]`,
  scripts `build` (tsc only), `typecheck`, `lint`, `test`; dependency `yaml` for the packed tools.
- `integrations/installer/tsconfig.json`, `integrations/installer/tsconfig.build.json` - same options as
  `integrations/specsmd`.
- `integrations/installer/src/cli/manifest.ts` - types, `MANIFEST_KINDS`, `MANAGED_DIRS`, `NotImplementedError`,
  `ManifestError`, `ManifestCheckError`; `parseManifest`, `loadManifest`, `checkManifest` throw the sentinel.
- `integrations/installer/src/cli/version.ts` - `packageVersion()` throws the sentinel.
- `integrations/installer/src/cli/build.ts` - `BuildOptions`, `buildPackage()` throws the sentinel; entry point
  throws the sentinel.
- `integrations/installer/src/cli/main.ts` - `main(argv): number` throws the sentinel; sets `process.exitCode`.
- `package.json` - renamed to `clodus-workspace`, workspace `integrations/installer` added.

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "package-layout#AC-1":
    tests:
      - "integrations/installer/test/cli/package.test.ts::package-layout > AC-1 tarball > tarball has bin, tools, templates"
      - "integrations/installer/test/cli/package.test.ts::package-layout > AC-1 tarball > tarball has no test, coverage or runtime state"
      - "integrations/installer/test/cli/package.test.ts::package-layout > AC-1 assembly > build copies the tools and every listed source to its target"
  "package-layout#AC-2":
    tests:
      - "integrations/installer/test/cli/cli.test.ts::package-layout > AC-2 help lists the four subcommands"
      - "integrations/installer/test/cli/cli.test.ts::package-layout > AC-2 unknown subcommand frobnicate exits with code 2"
      - "integrations/installer/test/cli/cli.test.ts::package-layout > AC-2 unknown subcommand instal exits with code 2"
      - "integrations/installer/test/cli/cli.test.ts::package-layout > AC-2 unknown subcommand remove exits with code 2"
  "package-layout#AC-3":
    tests:
      - "integrations/installer/test/cli/cli.test.ts::package-layout > AC-3 --version prints the package.json version"
      - "integrations/installer/test/cli/cli.test.ts::package-layout > AC-3 packageVersion returns the package.json version"
  "template-manifest#AC-1":
    tests:
      - "integrations/installer/test/cli/manifest.test.ts::template-manifest > AC-1 manifest entries > every entry has source, target and a known kind"
      - "integrations/installer/test/cli/manifest.test.ts::template-manifest > AC-1 manifest entries > all toolkit files listed"
      - "integrations/installer/test/cli/manifest.test.ts::template-manifest > AC-1 manifest entries > parseManifest returns the entries of a valid manifest"
      - "integrations/installer/test/cli/manifest.test.ts::template-manifest > AC-1 manifest entries > parseManifest rejects text that is not JSON"
      - "integrations/installer/test/cli/manifest.test.ts::template-manifest > AC-1 manifest entries > parseManifest rejects entries that are not an array"
      - "integrations/installer/test/cli/manifest.test.ts::template-manifest > AC-1 manifest entries > parseManifest rejects an unknown kind"
      - "integrations/installer/test/cli/manifest.test.ts::template-manifest > AC-1 manifest entries > parseManifest rejects a missing target"
      - "integrations/installer/test/cli/manifest.test.ts::template-manifest > AC-1 manifest entries > parseManifest rejects a managed entry without source"
      - "integrations/installer/test/cli/manifest.test.ts::template-manifest > AC-1 manifest entries > parseManifest rejects a seed entry without source"
      - "integrations/installer/test/cli/manifest.test.ts::template-manifest > AC-1 manifest entries > parseManifest rejects an overlay-dir entry with source"
      - "integrations/installer/test/cli/manifest.test.ts::template-manifest > AC-1 manifest entries > parseManifest rejects an absolute source"
      - "integrations/installer/test/cli/manifest.test.ts::template-manifest > AC-1 manifest entries > parseManifest rejects an absolute target"
      - "integrations/installer/test/cli/manifest.test.ts::template-manifest > AC-1 manifest entries > parseManifest rejects a source with a parent segment"
      - "integrations/installer/test/cli/manifest.test.ts::template-manifest > AC-1 manifest entries > parseManifest rejects a target with a parent segment"
      - "integrations/installer/test/cli/manifest.test.ts::template-manifest > AC-1 manifest entries > parseManifest rejects an overlay-dir target with a parent segment"
  "template-manifest#AC-2":
    tests:
      - "integrations/installer/test/cli/manifest.test.ts::template-manifest > AC-2 build check > check reports a missing source"
      - "integrations/installer/test/cli/manifest.test.ts::template-manifest > AC-2 build check > check reports an unlisted managed file .specsmd/aidlc/templates/new-template.md"
      - "integrations/installer/test/cli/manifest.test.ts::template-manifest > AC-2 build check > check reports an unlisted managed file .claude/agents/new-agent.md"
      - "integrations/installer/test/cli/manifest.test.ts::template-manifest > AC-2 build check > check reports an unlisted managed file .claude/skills/new-skill/SKILL.md"
      - "integrations/installer/test/cli/manifest.test.ts::template-manifest > AC-2 build check > check reports an unlisted managed file .claude/commands/new-command.md"
      - "integrations/installer/test/cli/manifest.test.ts::template-manifest > AC-2 build check > check accepts unlisted files outside the managed directories"
      - "integrations/installer/test/cli/manifest.test.ts::template-manifest > AC-2 build check > check reports an unlisted managed file for any file set"
      - "integrations/installer/test/cli/manifest.test.ts::template-manifest > AC-2 build check > build fails"
  "template-manifest#AC-3":
    tests:
      - "integrations/installer/test/cli/manifest.test.ts::template-manifest > AC-3 project-specific files > no project-specific source or target"
      - "integrations/installer/test/cli/manifest.test.ts::template-manifest > AC-3 project-specific files > repository-specific files come from template files"
properties:
  - { ref: "template-manifest#AC-2", test: "integrations/installer/test/cli/manifest.test.ts::template-manifest > AC-2 build check > check reports an unlisted managed file for any file set" }
extensions:
  "f-95c81b486a80":
    tests:
      - "integrations/installer/test/cli/third-party-notices.test.ts::template-manifest > AC-1 third-party notices > the license notice is a managed entry installed at the same path"
      - "integrations/installer/test/cli/third-party-notices.test.ts::template-manifest > AC-1 third-party notices > the assembled package ships the license notice"
    epoch: 2
```

## Properties

- `template-manifest#AC-2`: For any file under a managed directory that no entry lists, the check SHALL report it
  (and only those) - `integrations/installer/test/cli/manifest.test.ts::template-manifest > AC-2 build check > check
  reports an unlisted managed file for any file set`; generator: 1..8 unique `.md` paths under one of `MANAGED_DIRS`
  with 0..2 directory segments `[a-z0-9-]{1,8}`, and a random listed/unlisted flag per path; 40 runs, each on a fresh
  temporary repository.

## Manual Criteria

None. `package-layout#AC-3` "written into the install records" is covered here only by `packageVersion()` being the
version source; the records are written and checked by the bolts that implement `install`.

## Extensions

- `f-95c81b486a80` (epoch 2): manifest omits `.claude/THIRD_PARTY_NOTICES.md`, which listed skill and agent files
  name as the location of their license texts - `integrations/installer/test/cli/third-party-notices.test.ts::template-manifest > AC-1 third-party notices > the license notice is a managed entry installed at the same path`,
  `integrations/installer/test/cli/third-party-notices.test.ts::template-manifest > AC-1 third-party notices > the assembled package ships the license notice`
