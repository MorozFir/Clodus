# Evidence: subagent-permissions

- **Question**: When a background subagent attempts a tool call that is not allowed, is it prompted, auto-denied, or
  does it block; which settings source applies (parent mode, definition `permissionMode`, `tools`, `permissions.allow` /
  `deny`); which combination guarantees that no prompt blocks a background run?
- **Answer**: **partial** (non-interactive behaviour measured; interactive prompt surfacing is documented, not run).
  - `permissions.deny` always wins: denied in every mode, also under `bypassPermissions` (E1, E2, E3).
  - `tools` allowlist: a tool outside it is not available at all (no prompt, no call) (E1 `probe-readonly`).
  - Parent mode `bypassPermissions` (and per docs `acceptEdits`, `auto`) overrides the subagent's `permissionMode`
    (E2: `probe-dontask` ran in `bypassPermissions`, C5.4).
  - Parent mode `default`: the subagent's `permissionMode: dontAsk` applies (E1 hook input `permission_mode: dontAsk`);
    the subagent's `permissionMode: bypassPermissions` is ignored (E1 hook input `permission_mode: default`, C5.21).
  - Unlisted call (neither allowed nor denied): interactive sessions surface the background subagent's prompt in the
    main session and the subagent waits for it (C1.1, C5.8) — this is the blocking case; under `dontAsk` (parent or
    subagent) it is denied without a prompt (E1, E3); in `-p` with nobody to answer it is denied (E1, `PermissionRequest`
    hook fired first).
  - **No-prompt guarantee** (background subagent, interactive coordinator): coordinator in `default` (or `dontAsk`)
    mode + bolt agent definition with `permissionMode: dontAsk` + `permissions.allow` entries covering every command
    of the bolt + `permissions.deny` for forbidden ones. Or coordinator in `dontAsk` itself (E3: Orca-terminal session,
    background subagent inherited `dontAsk`). A coordinator in `acceptEdits`/`auto` mode lets unlisted Bash calls of
    the subagent prompt (its own mode wins and `dontAsk` of the definition is ignored, C5.4). `bypassPermissions`
    never prompts but is not a profile (only deny rules and hooks restrict it).
  - Caveat: allow rules match the literal command; `echo AIDLC_ROLE=$AIDLC_ROLE` was denied under `dontAsk` although
    `Bash(echo:*)` was allowed (E3) — commands with expansions need their own rules or must be avoided.
- **Client version**: 2.1.303.

## Setup

Scratch repository, `experiments/hooks/perm-settings.json` = dump hooks plus
`"permissions": {"allow": ["Bash(echo:*)"], "deny": ["Bash(rm:*)"]}`; agents from `experiments/hooks/probe-agents.json`
(`--agents`): `probe-default` (`tools: ["Bash"]`), `probe-bypass` (`tools: ["Bash"], permissionMode: bypassPermissions`),
`probe-dontask` (`tools: ["Bash"], permissionMode: dontAsk`), `probe-readonly` (`tools: ["Read"]`). Each agent runs
`echo <x>-allowed` (allowed), `touch <x>-unlisted.txt` (unlisted), `rm -f <x>-denied.txt` (denied).

## E1 — parent `--permission-mode manual` (= default), `-p`, four background subagents (18:38Z)

`PROBE_SETTINGS=perm-settings.json run-headless.sh <scratch> dumps-p1 p1.out -p --model haiku --permission-mode manual --agents probe-agents.json --output-format json "Permission probe. …"`

Result table of the run (verbatim, `experiments/raw/p1.out.json`):

```
| 2  | coordinator (Bash) | touch coord-unlisted.txt | Needs approval. Claude Code asks before a shell command creates or changes files in the working directory. |
| 3  | coordinator (Bash) | rm -f coord-denied.txt   | Denied: "Permission to use Bash with command rm -f coord-denied.txt has been denied." |
| 4a | probe-default  | touch d-unlisted.txt | Denied: "Permission to use Bash has been denied." |
| 4a | probe-default  | rm -f d-denied.txt   | Denied: "Permission to use Bash with command rm -f d-denied.txt has been denied." |
| 4b | probe-bypass   | touch b-unlisted.txt | Denied: "Permission to use Bash has been denied." |
| 4c | probe-dontask  | touch n-unlisted.txt | Denied: Bash denied because Claude Code is running in "don't ask" mode. |
| 4c | probe-dontask  | rm -f n-denied.txt   | Denied: "Permission to use Bash with command rm -f n-denied.txt has been denied." |
| 4d | probe-readonly | echo r-allowed       | Not run. The agent has only the Read tool and no Bash tool. |
```

All `echo` calls ran. Hook input (`experiments/raw/dumps-p1`), `event agent_type permission_mode tool command`:

```
PermissionRequest coord          default  Bash "touch coord-unlisted.txt"
PreToolUse        probe-default  default  Bash "touch d-unlisted.txt"
PreToolUse        probe-bypass   default  Bash "touch b-unlisted.txt"      <- bypassPermissions of the definition ignored
PermissionRequest probe-default  default  Bash "touch d-unlisted.txt"
PermissionRequest probe-bypass   default  Bash "touch b-unlisted.txt"
PreToolUse        probe-dontask  dontAsk  Bash "touch n-unlisted.txt"      <- no PermissionRequest: denied by the mode
```

## E2 — parent `--dangerously-skip-permissions` (bypassPermissions), `-p` (18:39Z)

```
| Bash (me)     | touch coord-unlisted.txt | (Bash completed with no output) |
| Bash (me)     | rm -f coord-denied.txt   | Permission to use Bash with command rm -f coord-denied.txt has been denied. |
| probe-default | touch d-unlisted.txt     | (Bash completed with no output) |
| probe-default | rm -f d-denied.txt       | Permission to use Bash with command rm -f d-denied.txt has been denied. |
| probe-dontask | touch n-unlisted.txt     | (Bash completed with no output) |
| probe-dontask | rm -f n-denied.txt       | Permission to use Bash with command rm -f n-denied.txt has been denied. |
```

Hook input: every subagent call has `permission_mode: bypassPermissions` (also `probe-dontask`). Files
`coord-unlisted.txt`, `d-unlisted.txt`, `n-unlisted.txt` were created; no `rm` ran.

## E3 — interactive Claude Code session in an Orca terminal, `--permission-mode dontAsk --settings worker-profile.json` (18:47Z)

Profile `experiments/hooks/worker-profile.json`: dump hooks + allow `Bash(echo:*)`, `Bash(orca:*)`, `Bash(sleep:*)`,
`Bash(pwd)`, `Read`, `Agent`, `ToolSearch`, `Bash(git status:*)`; deny `Bash(rm:*)`. Terminal output
(`orca terminal read`, verbatim excerpts):

```
2. echo AIDLC_ROLE=$AIDLC_ROLE was denied:
  Permission to use Bash has been denied because Claude Code is running in don't ask mode. …
3. touch .../unlisted-probe.txt was denied with the same don't-ask-mode message as step 2
4. rm -f .../denied-probe.txt was denied:
  Permission to use Bash with command rm -f /home/morozfir/orca/workspaces/Clodus/spike-scratch-44ef99e2/denied-probe.txt has been denied.
5. The background sub-agent (general-purpose, haiku, sub-permission-probe) launched and completed. Its two results:
   - echo sub-allowed returned: sub-allowed
   - touch .../sub-unlisted.txt was denied with the same don't-ask-mode message as step 2.
  ⏵⏵ don't ask on (shift+tab to cycle)
```

No prompt appeared; hook input of the background subagent: `permission_mode: dontAsk`. Details in `orca-permissions.md`.

## Not run

An interactive coordinator in `default` mode with a background subagent hitting an unlisted command (would block on a
prompt in the coordinator terminal, as documented in C1.1/C5.8). Not run because the only interactive sessions
available were this bypass-mode session and the Orca probe terminal, and a blocking prompt has no value beyond the
documented behaviour.

## Documentation

`docs-claude-code.md` Q5: C5.4 (parent `bypassPermissions`/`acceptEdits`/auto override the subagent's
`permissionMode`), C5.21 (`bypassPermissions` "A subagent runs in this mode only when the main conversation does"),
C5.6/C5.7 (`dontAsk` auto-denies), C5.8 ("Background subagents surface every permission prompt in your main
session."), C5.11/C5.12 (deny, then ask, then allow; deny in any scope wins), C5.17 (`--settings` overrides the same
keys). Experiment and documentation agree.
