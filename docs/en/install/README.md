# Installation

[Русский](../../ru/install/README.md)

## 1. Purpose

The `clodus` npm package installs the toolkit in two scopes. The system scope puts the `aidlc-*` command line tools,
the `clodus` binary and the MCP registrations on the machine. The project scope writes the toolkit files into one git
repository and records what it wrote. Every command is idempotent: a second run with the same inputs changes nothing.

Pages of this guide:

- [Installation](README.md): this page, prerequisites, commands, options, exit codes, upgrade, uninstall, limitations.
- [Settings and first run](settings.md): project and personal settings, key table, first run of the master command.
- [Doctor](doctor.md): `clodus doctor` checks, `--fix`, exit codes.

## 2. Prerequisites

| Need | When |
|------|------|
| Node >= 20.19 | always |
| git | always |
| Go | `--from-source` (builds the `clodus` binary from a source checkout) |
| docker | `--searxng` (managed SearXNG) |
| `apt-get`, `dnf` or `brew` | installation of gitleaks (unless `--no-gitleaks`) |

A missing prerequisite ends the command with exit code 3 and one line per missing item with an installation hint.

## 3. Install

### 3.0 One-command installation

```sh
curl -fsSL https://raw.githubusercontent.com/MorozFir/Clodus/main/scripts/bootstrap.sh | sh
curl -fsSL https://raw.githubusercontent.com/MorozFir/Clodus/main/scripts/bootstrap.sh | sh -s -- --dry-run
```

`scripts/bootstrap.sh` needs only `curl` (or `wget`) and `sh`; it installs everything else:

1. git, tar, gzip and curl through `apt-get`, `dnf` or `brew` (as root or through `sudo`) when they are missing.
2. Node.js 22 from nodejs.org into `<data>/clodus/node` with SHA-256 verification when `node` is missing or older than
   20.19; `node`, `npm` and `npx` are linked into the bin directory.
3. The repository at `CLODUS_REF` (default `main`) is cloned into `CLODUS_SRC_DIR` (default `$XDG_DATA_HOME/clodus/src`,
   else `$HOME/.local/share/clodus/src`), or an existing checkout is moved to that ref. `CLODUS_REPO_URL` overrides the
   repository address.
4. Go from go.dev into `<data>/clodus/go` with SHA-256 verification when `go` is missing or older than 1.21.
5. `npm ci`, then the build of `integrations/specsmd` and `integrations/installer`.
6. `clodus install --from-source --yes` with the given options in the directory the script was started from; prompts
   such as the `sudo` password read the terminal.
7. The bin directory (`CLODUS_BIN_DIR`, default `$HOME/.local/bin`) is added to `PATH` in `~/.profile`, `~/.bashrc` and
   `~/.zshrc` when it was not in `PATH`; the installer CLI is linked as `clodus-installer`.

Run the script inside the project repository: the MCP registration is written into the project (`.mcp.json`,
`.clodus/`) and is skipped outside a git repository. Running the script again updates the checkout and the installation:
changed tools are reinstalled and the binary is rebuilt also when the version is the same. Exit codes: 3 missing
prerequisite that cannot be installed, 4 unsupported platform, 5 checksum failure, otherwise the code of the failed step.

After a bootstrap installation the `clodus` command is the binary; the installer commands of this page run as
`clodus-installer <command>` (`clodus-installer doctor`, `clodus-installer upgrade`, `clodus-installer uninstall`).

```sh
npx clodus install
```

Without options the command runs the system scope and then the project scope for the git repository that contains the
current directory. Outside a git repository the project scope is skipped with a message and the exit code stays 0.

```text
clodus install [--scope <system|project|all>] [--yes|-y] [--dry-run] [--force] [--from-source]
               [--client <claude|codex>] [--bin-dir <dir>] [--data-dir <dir>]
               [--searxng] [--no-gitleaks] [--providers <list>]
```

| Option | Meaning |
|--------|---------|
| `--scope <system\|project\|all>` | Scope to act on; default `all` |
| `--yes`, `-y` | Do not ask for confirmation (privileged commands are still printed before they run) |
| `--dry-run` | Print the plan, change nothing |
| `--force` | Overwrite locally modified managed project files |
| `--from-source` | Build the `clodus` binary from the source checkout instead of downloading a release (needs Go) |
| `--client <claude\|codex>` | Client to set up; repeatable or comma separated; default `claude` |
| `--bin-dir <dir>` | Directory for the tool links and the binary; default `$CLODUS_BIN_DIR`, else `$HOME/.local/bin` |
| `--data-dir <dir>` | Directory for the system data and the install record; default `$XDG_DATA_HOME/clodus`, else `$HOME/.local/share/clodus` |
| `--searxng` | Install the managed SearXNG (needs docker) |
| `--no-gitleaks` | Do not install gitleaks |
| `--providers <list>` | Search providers passed to the `clodus setup` step |
| `--help` | Print the usage text; `--version` prints the package version |

`upgrade` accepts the same options. `uninstall` accepts `--yes`, `--dry-run`, `--bin-dir`, `--data-dir`. `doctor`
accepts `--json`, `--fix`, `--bin-dir`, `--data-dir`. An unknown option or a missing value is a usage error (exit 2).

### 3.1 System scope

The command checks the prerequisites, verifies the platform (Linux or macOS, amd64 or arm64), downloads the release
archive `clodus_<os>_<arch>.tar.gz` from the release address (override with `CLODUS_RELEASE_BASE_URL`), verifies its
SHA-256 against `checksums.txt`, refuses an archive with absolute or parent-directory paths, and then:

1. Links the tools `aidlc-git`, `aidlc-gate`, `aidlc-run`, `aidlc-models`, `aidlc-hook`, `aidlc-metrics` and
   `aidlc-sync` into the bin directory. A path that exists and is not owned by the installer is kept and reported.
   When the bin directory is not in `PATH` the command prints a hint.
2. Installs the `clodus` binary into the bin directory; a prior binary is backed up and restored on uninstall.
3. Places `agents/` and `deploy/` in the data directory.
4. Registers the MCP servers in the selected clients through `clodus setup`.
5. Installs gitleaks through `apt-get`, `dnf` or `brew`. The command is shown first and asks for confirmation (`--yes`
   confirms); a privileged command runs through `sudo` unless the user is root.

What is written to the system is listed in the install record `install-record.json` in the data directory (schema
`clodus-system-install/v1`): package version, bin and data directories, every tool link with its target and SHA-256,
the binary with its origin (`release` or `source`) and backup, the data parts with the flag whether each existed before,
the MCP registrations with the flag whether each existed before, the installed and the kept packages, and the managed
SearXNG flag. Uninstall works from this record only.

### 3.2 Project scope

The project scope needs a git repository. It reads the template manifest of the package
(`integrations/installer/src/templates/manifest.json`, packed as `dist/templates/manifest.json`), whose entries have a
target path and a kind:

| Kind | Behavior |
|------|----------|
| `managed` | Written when absent; a differing file is kept unless `--force`; replaced on upgrade while unmodified |
| `seed` | Written only when absent; an existing file is never overwritten, also with `--force` |
| `overlay-dir` | Declared in the manifest schema; never written (the manifest of this version has no such entry) |

The seed files are `.claude/settings.json`, `CLAUDE.md`, `AGENTS.md` (only with the client `codex`), `.mcp.json`,
`memory-bank/git.yaml`, `memory-bank/execution.yaml`, `memory-bank/autonomy.yaml`, `memory-bank/verification.yaml`,
`memory-bank/model-selection.yaml` and `memory-bank/policies/test-execution.md`. The managed files are the AI-DLC flow
under `.specsmd/` (scripts, skills, templates, `manifest.yaml`) and the commands, definitions, skills and
`THIRD_PARTY_NOTICES.md` under `.claude/`.

Besides the template files the command writes:

- `.clodus/install-manifest.json` (schema `clodus-install-manifest/v1`): package version, selected clients and the
  SHA-256 of every written template, keyed by target path. It is committed with the project; the upgrade and the doctor
  compare files against it.
- A block in `.gitignore` between the lines `# >>> clodus managed block >>>` and `# <<< clodus managed block <<<`. It
  ignores `CLAUDE.local.md`, `memory-bank/*.local.yaml`, `.claude/settings.local.json`, `.clodus/state.db*`,
  `.clodus/audit.log`, `.clodus/mcp-grants.json*`, `.clodus/state.lock*`, `.aidlc-sync/`,
  `memory-bank/model-selection.state.yaml` and the run state of bolts and intents. The install manifest is
  intentionally not ignored. Lines outside the block are kept; inconsistent markers are an error.

The report lists one line per path: `create`, `update`, `delete`, `unchanged`, `keep-modified` (with a `diff` command),
`keep-existing`, `keep-removed-modified`, `keep-not-a-file`. Kept local changes are reported with exit code 0.

### 3.3 Exit codes

| Code | Meaning |
|------|---------|
| 0 | Success (also: nothing to do, project scope skipped, kept conflicts reported) |
| 1 | Error (failed command, build, unpack or download) |
| 2 | Usage error (unknown option, missing value, bad `--scope` or `--client`, `--from-source` without `go.mod`) |
| 3 | Missing prerequisite (Node, git, Go, docker, gitleaks without a package manager) |
| 4 | Unsupported platform |
| 5 | Checksum failure or unsafe or incomplete release archive |
| 6 | No system install record (`upgrade`, `uninstall`) |
| 7 | A privileged command or a removal was declined |
| 20 | Project scope outside a git repository (`--scope project`) |
| 21 | Project scope not installed: no `.clodus/install-manifest.json` (`upgrade --scope project`; with `--scope all` the project step is skipped with exit 0) |

## 4. Upgrade

```sh
npx clodus upgrade
```

Runs the system upgrade, then the project upgrade; the options are those of `install`. The system upgrade needs the
install record (exit 6 without it) and rewrites tools, binary and record when the package version differs. The
project upgrade needs `.clodus/install-manifest.json` (exit 21 without it):

- a managed file whose hash equals the recorded one is replaced with the new template;
- a locally modified managed file is kept and reported with a `diff` command; `--force` replaces it;
- a seed file is never overwritten;
- a file that left the template set is deleted only when it is unmodified.

## 5. Uninstall

```sh
npx clodus uninstall [--yes] [--dry-run]
```

Removes the system installation and exactly what the install record lists:

- MCP registrations created by the installer, through `clodus setup`; a registration that existed before is kept;
- packages installed by the installer (confirmed, privileged); a package that existed before is kept;
- the binary, restoring the prior one from the backup; a binary changed after the install is kept;
- tool links; a link or target changed after the install is kept;
- data parts that did not exist before the install;
- the install record last, together with the empty data directory.

`--dry-run` prints the plan. Without a record the command exits 6 and removes nothing; a declined removal keeps the
record and exits 7. Project files are never removed: `.specsmd/`, `.claude/`, `memory-bank/`, `.clodus/` and the
`.gitignore` block stay in the repository and are removed by the project owner with git.

## 6. Known limitations

- gitleaks is installed only through `apt-get`, `dnf` or `brew`; elsewhere install it from the gitleaks releases page
  or pass `--no-gitleaks`.
- The real npm publish of the package is a manual release step; until a version is published, run the command from a
  checkout of the repository.
- Windows is not supported (exit 4).
- The release archive is downloaded from the release address; offline machines need `--from-source` or a mirror set with
  `CLODUS_RELEASE_BASE_URL`.

The researcher installation by script is described in [Researcher installation](../research/installation.md); the
`npx clodus install` flow installs the same binary and registrations.
