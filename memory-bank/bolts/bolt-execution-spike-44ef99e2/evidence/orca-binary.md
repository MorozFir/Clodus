# Evidence: orca-binary

- **Question**: What does bare `orca` resolve to inside and outside an Orca terminal; which environment variable
  reliably marks an Orca-managed terminal; when are `ORCA_CLI_COMMAND` and `ORCA_DEV_REPO_ROOT` set; is
  `ORCA_CLI_COMMAND` a single path or a command line?
- **Answer**: **partial** (Linux, packaged AppImage build; WSL and dev-checkout variables not observable here).
  - Inside an Orca terminal: `orca` -> `/home/morozfir/.config/orca/linux-orca-cli-shim/orca`, a bash shim
    `exec '/home/morozfir/.cache/orca/appimage/launcher/orca-ide' "$@"` (the shim directory is first in `PATH` and
    equals `ORCA_CLI_BIN_DIR`). `orca-ide` -> `/tmp/.mount_orca-…/orca-ide` (the mounted AppImage).
  - Outside (clean login shell `env -i HOME=… bash -lc`): `orca` -> `/usr/bin/orca`, the GNOME Orca screen reader
    (Python script, package `orca`); `orca-ide` -> `/home/morozfir/.local/bin/orca-ide` (symlink to the launcher) in
    bash; **not found** in a clean `zsh -lic` (its login `PATH` lacks `~/.local/bin`). So outside Orca even `orca-ide`
    may be missing from `PATH`; `~/.local/bin/orca-ide` / `~/.cache/orca/appimage/launcher/orca-ide` are the fixed paths.
  - Marker of an Orca-managed terminal: `ORCA_TERMINAL_HANDLE` (`term_<uuid>`), together with `ORCA_PANE_KEY`,
    `ORCA_CLI_BIN_DIR`, `ORCA_WORKTREE_ID`. Limits: every process started from an Orca terminal inherits them (a headless
    `claude -p` and its subagents saw the caller's `ORCA_TERMINAL_HANDLE`, `subagent-hook-input.md`), so they mean
    "running under an Orca terminal", not "is a worker". `ORCA_AGENT_LAUNCH`/`ORCA_AGENT_LAUNCH_TOKEN` were present in
    this agent-launched worker terminal and absent in a terminal made with `terminal create --command`
    (`orca-hook-input.md`).
  - `ORCA_CLI_COMMAND`, `ORCA_DEV_REPO_ROOT`: not set in this Orca terminal nor outside. Per the guide, Orca exports
    `ORCA_CLI_COMMAND` "for managed WSL sessions" and `ORCA_DEV_REPO_ROOT` in a dev checkout (then use `orca-dev`); the
    guide says "use its value" without saying whether it may contain arguments — not determinable here.
  - Errors from a mis-resolved binary are not recoverable by falling through: the guide forbids it.
- **Orca version**: `orca --version` -> `1.4.230`; `~/.local/bin/orca-ide --version` -> `1.4.230`;
  `/tmp/.mount_orca-lAhMpBn/orca-ide --version` -> `1.4.230`. Binary used for all experiments: `orca` inside the Orca
  terminal (the shim, which the error receipts name `orca-ide`: `"originalCommand": ["orca-ide", "orchestration", …]`).

## Transcript (2026-10-19 18:45Z)

Inside the Orca terminal of this worker:

```
$ command -v orca            -> /home/morozfir/.config/orca/linux-orca-cli-shim/orca
$ command -v orca-ide        -> /tmp/.mount_orca-lAhMpBn/orca-ide
$ file $(command -v orca)    -> Bourne-Again shell script, ASCII text executable
$ cat $(command -v orca)     -> #!/usr/bin/env bash
                                exec '/home/morozfir/.cache/orca/appimage/launcher/orca-ide' "$@"
$ env | grep -E '^ORCA_(CLI_COMMAND|DEV_REPO_ROOT|CLI_BIN_DIR|TERMINAL_HANDLE|PANE_KEY)'
ORCA_TERMINAL_HANDLE=term_82f1b8b6-25d7-4235-ae04-0ebe4f3a1e50
ORCA_PANE_KEY=<set>
ORCA_CLI_BIN_DIR=/home/morozfir/.config/orca/linux-orca-cli-shim
PATH entries 1 and 4: /home/morozfir/.config/orca/linux-orca-cli-shim; 7: /tmp/.mount_orca-lAhMpBn
```

Outside (no Orca variables):

```
$ env -i HOME=$HOME USER=$USER TERM=xterm bash -lc 'echo PATH=$PATH; command -v orca; command -v orca-ide; env | grep ^ORCA_ || echo "no ORCA_ vars"'
PATH=/home/morozfir/.local/bin:/usr/local/bin:/usr/bin:/bin:/usr/local/games:/usr/games
/usr/bin/orca
/home/morozfir/.local/bin/orca-ide
no ORCA_ vars
$ env -i HOME=$HOME USER=$USER TERM=xterm zsh -lic 'command -v orca || …; command -v orca-ide || echo "zsh orca-ide: not found"'
/bin/orca
zsh orca-ide: not found
$ dpkg -S /usr/bin/orca   -> orca: /usr/bin/orca
$ head -3 /usr/bin/orca   -> #! /usr/bin/python3 / # / # Orca
$ ls -la ~/.local/bin/orca-ide -> … -> /home/morozfir/.cache/orca/appimage/launcher/orca-ide
```

## Documentation

`~/.agents/skills/orchestration/SKILL.md:30-43` ("Resolve the CLI for this session"):

> - If the `ORCA_CLI_COMMAND` environment variable is set, use its value. Orca exports this for managed WSL sessions.
> - Otherwise, in a dev checkout whose session exposes `ORCA_DEV_REPO_ROOT`, use `orca-dev`.
> - Otherwise, on Linux outside an Orca-managed terminal, use `orca-ide`. Never run bare `orca` there — outside Orca's
>   terminals it normally resolves to the GNOME Orca screen reader (`/usr/bin/orca`) and starts speech on the user's
>   machine.
> - Otherwise, use `orca`.
>
> If the selected executable cannot run, report its exact error and stop. Do not fall through to another executable,
> which could silently target a different Orca build.

The version-matched guide (`orca skills get orchestration --full`, Orca 1.4.230) says: "Use the executable you used to
run `skills get` for the entire run. … If it fails, report that exact error instead of switching."

## Consequence for `orca-binary-resolution`

Resolution order: `ORCA_CLI_COMMAND` (treat as one executable path; if it contains whitespace, refuse with a clear
message until a WSL sample shows the form), `ORCA_DEV_REPO_ROOT` -> `orca-dev`, `ORCA_TERMINAL_HANDLE` set -> `orca`,
otherwise `orca-ide` from `PATH`, then `~/.local/bin/orca-ide`; never bare `orca` without `ORCA_TERMINAL_HANDLE`. A
probe must run `<binary> --version` / `status --json` and report failure without switching binaries. Current code calls
bare `orca` (`integrations/specsmd/src/models/delegate/executor.ts:101,109-114`, `orca.ts:35-48`).
