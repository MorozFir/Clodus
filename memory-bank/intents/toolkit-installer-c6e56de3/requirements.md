---
intent: toolkit-installer-c6e56de3
phase: inception
status: inception-complete
created: 2026-12-16T13:07:30Z
updated: 2026-12-16T13:20:00Z
git:
  schema: aidlc-git-state/v2
  topic_branch: feature/toolkit-installer
  target_branch: dev
  topic_worktree: /home/morozfir/orca/workspaces/Clodus/dev
autonomy: autonomous
---

# Requirements: Toolkit Installer

## Intent Overview

Clodus can today be used only inside its own repository: `scripts/install.sh` and `clodus setup` install the `clodus`
binary and register the researcher MCP server, but the AI-DLC flow (`.specsmd/`, `.claude/` agents, skills, commands
and hooks, the `aidlc-*` command line tools, the `memory-bank/` skeleton, `CLAUDE.md`) cannot be installed into
another project. This intent adds an installer distributed as an npm package and run as `npx clodus install`
(analogous to `npx specsmd install`) that installs both the system level (tools on PATH, binary, MCP registration,
external tools) and the project level (files in the target repository), separates project settings (committed) from
personal settings (git-ignored), and makes the first master agent activation perform the user setup.

Type: New feature. In scope: npm package `clodus`, commands `install`, `upgrade`, `doctor`, `uninstall` (system
scope), project templates, `.gitignore` management, local settings overlay, master agent first-run setup, bilingual documentation.

## Functional Requirements

### FR-1: npm package

- The repository builds a publishable npm package `clodus` with a `bin` entry `clodus` (Node front end) that contains
  the built `aidlc-*` tools, the project templates and the installer.
- The package version identifies the toolkit version written into the install manifest.

### FR-2: System scope installation

- `npx clodus install` installs the `aidlc-*` tools (aidlc-git, aidlc-gate, aidlc-run, aidlc-models, aidlc-hook,
  aidlc-metrics, aidlc-sync) on PATH for the user (no `sudo` for this step).
- Installs the Go binary `clodus`: release archive with checksum verification by default, build from source when Go
  is present and `--from-source` is given (reuses the logic of `scripts/install.sh`).
- Registers the MCP servers in the selected clients (Claude Code, Codex CLI) through `clodus setup`.
- Installs external tools (gitleaks; SearXNG through docker when chosen) through the OS package manager (apt, dnf,
  brew) or a verified release download; every privileged command is shown and confirmed before it runs.
- Missing base prerequisites that are not installed (Node >= 20.19, git, optional Go, optional docker) are reported
  with the install instruction and a distinct exit code.

### FR-3: Project scope installation

- In a git repository the installer writes the project files: `.specsmd/aidlc/`, `.claude/agents/`, `.claude/skills/`,
  `.claude/commands/`, `.claude/settings.json` (hooks), `memory-bank/` skeleton (standards empty, policies, default
  `git.yaml`, `execution.yaml`, `autonomy.yaml`, `verification.yaml`, `model-selection.yaml`), `CLAUDE.md` template
  and `AGENTS.md` when Codex is selected.
- Existing project-owned files are never overwritten silently: a conflicting file is reported and kept unless
  `--force` is given; overlay files inside installed directories are never written.
- An install manifest (toolkit version, file list with hashes) is written and committed with the project files.

### FR-4: Upgrade

- `npx clodus upgrade` updates installed project files to the package version; files modified locally since the
  manifest hash are not overwritten and are reported (or merged three-way where the base is available).
- The system scope is upgraded by the same command; the manifest version is updated.

### FR-5: Project and personal settings

- Project settings (committed): `memory-bank/*.yaml`, `memory-bank/standards/`, `memory-bank/policies/`, `CLAUDE.md`,
  `.claude/settings.json`.
- Personal settings (git-ignored): `CLAUDE.local.md` (`agent_language`), `memory-bank/*.local.yaml` (models,
  autonomy level, worktree provider and other per-developer keys), `.claude/settings.local.json`.
- A personal file overrides the keys of the project file of the same name; the tools that read `git.yaml`,
  `execution.yaml`, `autonomy.yaml` and `model-selection.yaml` apply the overlay. Each key is documented as project,
  personal or both.
- The installer adds one marked, idempotent block with personal and runtime entries to `.gitignore`.

### FR-6: First master agent activation

- On activation the master agent detects missing project setup and missing personal setup separately.
- Missing project setup: runs `project-init` and asks project type, standards, `target_branch`, test and coverage
  policy, verifiers; writes committed files.
- Missing personal setup: asks language, available models and clients, autonomy level, worktree provider; writes
  personal files only.
- A second developer cloning an initialized project is asked only the personal questions.

### FR-7: Doctor

- `clodus doctor` (also run by the master agent on first activation) checks the system tools, versions against the
  manifest, hooks, MCP registration, `.gitignore` block and settings validity, and prints a repair command per
  failure; `--fix` applies the repairs that need no privilege.

### FR-8: System scope uninstall

- `clodus uninstall` (also `npx clodus uninstall`) removes exactly what the installer put into the system: the
  `aidlc-*` tools, the `clodus` binary and its data directory, the MCP registrations it added to the clients, and the
  external tools and OS packages it installed itself.
- The installer records every system change (path, package, client registration, pre-existing state) in a system
  install record outside the repository (`$XDG_DATA_HOME/clodus/`); uninstall works only from this record.
- Anything that existed before the install (a package already present, a foreign MCP entry, a modified file) is kept
  and reported; privileged removals are shown and confirmed; `--dry-run` prints the removal plan.
- Project files in repositories are not removed by this command.

## Non-Functional Requirements

- Idempotent: repeated `install` makes no changes and reports none.
- Platforms: Linux and macOS; Node >= 20.19.
- Non-interactive mode `--yes` with all answers as flags; `--dry-run` prints the plan without changes.
- Every download is checksum-verified; no secret is written to a committed file.
- Code comments and documentation bilingual (CLAUDE.md sections 5, 6); docs in `docs/en/install/`, `docs/ru/install/`,
  README files updated.

## Out of Scope

- Publishing to the npm registry and creating GitHub releases (human-only).
- Windows support.
- Removal of project files from a repository.
