# Doctor

[Русский](../../ru/install/doctor.md)

## 1. Purpose

`clodus doctor` checks a system installation and the project installation of the current git repository. It reads the
install record and the install manifest, changes nothing without `--fix` and ends with exit code 0 when no check failed.

```text
clodus doctor [--json] [--fix] [--bin-dir <dir>] [--data-dir <dir>]
```

| Option | Meaning |
|--------|---------|
| `--json` | Print the result as one JSON object |
| `--fix` | Repair what needs no privilege, then run the checks again |
| `--bin-dir <dir>`, `--data-dir <dir>` | Directories of the installation, as for `install` |

The plain output has one line per check; a failed check adds the cause and the repair command. A check has the status
`pass`, `fail` or `skip` (the check does not apply because its prerequisite failed or the scope is absent; a skip never
fails the run).

## 2. Checks

System scope:

| Id | What is checked | Repair |
|----|-----------------|--------|
| `system.record` | the install record exists and parses | `clodus install --scope system` |
| `system.version` | record version equals the package version | `clodus upgrade`; `--fix` |
| `system.tools` | every tool is in the record, its link is a symbolic link to the recorded target, the target exists and matches the recorded SHA-256 | `clodus doctor --fix` |
| `system.path` | every tool is found on `PATH` | add the bin directory to `PATH` |
| `system.binary` | the `clodus` binary exists and matches the record | `clodus doctor --fix` |
| `system.mcp` | the MCP servers of the recorded clients are registered (skipped without registrations or after a binary failure) | `clodus setup --yes --source <dir> --clients <list>` |

Project scope (one `project.repository` skip outside a git repository):

| Id | What is checked | Repair |
|----|-----------------|--------|
| `project.manifest` | `.clodus/install-manifest.json` exists, is valid and has the package version | `clodus install --scope project`; `clodus upgrade`; `--fix` |
| `project.files` | every file of the manifest exists and matches its hash; a seed file may differ | missing files: `--fix`; modified files are only reported, review them and use `clodus install --scope project --force` |
| `project.hooks` | `.claude/settings.json` is valid JSON and registers the hooks `aidlc-hook pre-tool-use`, `subagent-stop`, `stop`, `session-start` | restore the hooks of the template by hand |
| `project.gitignore` | the clodus managed block of `.gitignore` is present and current | `--fix` |
| `project.settings` | the committed settings files parse as YAML mappings | fix the listed files |
| `project.personal-settings` | personal files parse and hold no unknown key and no `project` key | remove the listed keys |

## 3. Fix

`--fix` runs three kinds of repair for failed checks that carry one, then re-runs all checks and reports the
repairs as `fix <kind>: done|failed`:

- `system`: reinstall of the tools and the binary through the system upgrade (without gitleaks, with the clients of the
  record);
- `project-files`: rewrite of missing managed files by the project install or upgrade, local modifications kept;
- `gitignore`: rewrite of the managed `.gitignore` block.

A repair that needs elevated privileges is reported and never run.

## 4. Exit codes

| Code | Meaning |
|------|---------|
| 0 | every check passed or was skipped (after `--fix`, the checks are repeated) |
| 1 | a check failed, or a repair failed |
| 2 | usage error (unknown option) |
