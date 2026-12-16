---
stage: plan
bolt: project-scope-project-c6e56de3
created: 2026-12-16T14:00:00Z
---

## Implementation Plan: project-scope

### Objective

Project-scope install and upgrade of the toolkit files from the template set, the project install manifest with hashes, local-modification detection, and the managed `.gitignore` block. Command handlers are exposed as functions; wiring into the CLI belongs to the doctor bolt.

### Deliverables

- `src/project/hash.ts`, `src/project/install-manifest.ts`: sha256 helper; read, validate and write of `.clodus/install-manifest.json`.
- `src/project/gitignore.ts`: marker-delimited block, idempotent rewrite.
- `src/project/engine.ts`: `installProject` and `upgradeProject` returning a typed report.
- `src/project/commands.ts`: `projectInstall(opts)` and `projectUpgrade(opts)` returning an exit code and printing the report.
- Tests under `test/project/` using temp git repositories under TMPDIR.

### Dependencies

- `src/cli/manifest.ts` (`loadManifest`) and the assembled templates directory (`<templatesRoot>/<target>`, `<templatesRoot>/manifest.json`): read-only.

### Technical Approach

- Options: `projectRoot, force, dryRun, clients, packageVersion, templatesRoot`, optional `out` line sink.
- Git check: `git rev-parse --is-inside-work-tree`; failure gives exit code 20. Upgrade without install manifest gives 21. Other errors give 1.
- Install: `managed` written when absent, replaced only with `force` when different; `seed` written only when absent; `overlay-dir` skipped; `AGENTS.md` only when clients include `codex`. Differing files are kept and reported. Only files equal to the template are recorded in the manifest.
- Upgrade: managed file with hash equal to the recorded hash is replaced; modified file is kept and reported with a `diff -u` command; entries gone from the template set are deleted only when unmodified; manifest records the new version and hashes; `--dry-run` prints the plan with no writes.
- `.gitignore` block between `# >>> clodus managed block >>>` and `# <<< clodus managed block <<<`: personal files and runtime state; `.clodus/install-manifest.json` is not ignored. Rewrite replaces only the block; an unterminated block is an error.
- Target paths from the manifests are validated to stay inside the project root.

### Acceptance Criteria

- [ ] project-install AC-1..AC-4
- [ ] project-upgrade AC-1..AC-3
- [ ] gitignore-block AC-1..AC-2

Plan approved by coordinator (autonomous).
