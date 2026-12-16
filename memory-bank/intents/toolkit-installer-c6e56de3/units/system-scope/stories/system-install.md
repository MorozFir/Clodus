---
id: system-install
unit: system-scope
intent: toolkit-installer-c6e56de3
status: complete
priority: must
created: 2026-12-16T13:40:00.000Z
assigned_bolt: system-scope-system-c6e56de3
implemented: true
---

# Story: system-install

Requirement: FR-2, FR-4

## User Story

As the developer, I want `clodus install` to install the system tools, so that the toolkit works on a fresh machine.

## Acceptance Criteria

- [ ] **AC-1**: The `aidlc-*` tools are installed on PATH for the user without `sudo`; the target directory is reported and a PATH hint is printed when it is not on PATH.
- [ ] **AC-2**: The `clodus` binary is installed from a release archive with checksum verification, or built from source with `--from-source` when Go is present; a checksum mismatch exits with a distinct code and installs nothing.
- [ ] **AC-3**: MCP servers are registered in the selected clients through `clodus setup`; gitleaks and (when chosen) SearXNG are installed through apt, dnf, brew or a verified download, every privileged command is shown and confirmed, `--yes` confirms all.
- [ ] **AC-4**: A missing base prerequisite (Node >= 20.19, git, Go for `--from-source`, docker for SearXNG) is reported with an install instruction and a distinct exit code; it is never installed.
- [ ] **AC-5**: Every change is written to the system install record with its prior state; a repeated install changes nothing; `--dry-run` prints the plan only; a newer package version upgrades the installed tools and the record.
