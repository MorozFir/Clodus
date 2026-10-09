---
intent: git-workflow-87d7fac1
phase: inception
status: context-defined
updated: 2026-10-09T12:00:00Z
---

# System Context: git-workflow-87d7fac1

## System Overview

`aidlc-git` is a command line tool in `integrations/specsmd/` that performs every git operation of the AI-DLC
lifecycle: id generation and uniqueness checks, topic, work, release and hotfix branches, worktrees, stage commits,
integration merges, the intent completion gate and MR/PR preparation. It reads and writes the `git:` blocks of
memory-bank artifacts and the configuration `memory-bank/git.yaml`. Enforcement is split between the existing
`aidlc-hook pre-tool-use` Bash guard (agent sessions) and tracked repository git hooks (developers). The vendored AI-DLC
skills and scripts call `aidlc-git` at fixed points through the `aidlc-sync` patch set.

## Context Diagram

```mermaid
C4Context
    title System Context - git-workflow-87d7fac1

    Person(dev, "Developer", "Starts intents, approves checkpoints, confirms push and MR/PR")
    System_Ext(session, "Agent session", "Runs AI-DLC skills and calls aidlc-git through Bash")
    System(cli, "aidlc-git", "Ids, branches, worktrees, commits, integration, finish gate, MR/PR preparation")
    System(guard, "aidlc-hook + repository git hooks", "Bash guard rules, commit-msg, pre-commit, pre-push")
    System(gate, "aidlc-gate", "Verification loop; reads git.base_commit at init")
    SystemDb(mb, "memory-bank", "Artifacts with git: blocks, git.yaml, logs")
    System_Ext(git, "git", "Local repository, worktrees, remote")
    System_Ext(orca, "Orca runtime", "orca status, orca worktree create/rm")
    System_Ext(prtool, "PR tool (gh)", "Opens MR/PR after confirmation")

    Rel(dev, cli, "Runs, confirms publish")
    Rel(session, cli, "Calls from skills")
    Rel(session, guard, "Bash commands checked by")
    Rel(dev, guard, "git commit / push checked by")
    Rel(cli, mb, "Reads and writes git: blocks, logs, git.yaml")
    Rel(cli, git, "argv-only subprocesses")
    Rel(cli, orca, "Creates and removes worktrees")
    Rel(cli, prtool, "publish --confirm")
    Rel(gate, mb, "Reads bolt.md git.base_commit")
```

## Actors

| Actor | Type | Description | Primary Actions |
|-------|------|-------------|-----------------|
| Developer | Human | Owner of the topic branch and the intent | Starts topics, approves checkpoints, confirms `publish`, installs repository hooks, resolves merge conflicts |
| Agent session | System | Main session running AI-DLC skills | Calls `aidlc-git` commands from the skill steps; blocked from protected-branch operations and human-only commands |
| Role run | System | Subagents of the verification loop | Never call git write operations; existing role rules apply |
| AI-DLC skills and scripts | System | `.specsmd/aidlc/skills/**`, `scripts/bolt-complete.cjs` | Contain the fixed CLI calls (FR-18) |

## External Systems

| System | Purpose | Direction | Data Format | Protocol |
|--------|---------|-----------|-------------|----------|
| git | Branches, worktrees, commits, merges, tags, fetch, push | Both | argv, porcelain output | subprocess |
| Orca runtime | Worktree creation and removal visible in Orca IDE | Outbound | `--json` output | subprocess (`orca`) |
| Remote (GitHub `origin`) | Fetch for id checks and base; push only on `publish --confirm` | Both | git protocol | git |
| PR tool (`gh`) | Open MR/PR from prepared title and body | Outbound | argv, body file | subprocess, only on `publish --confirm` |
| `aidlc-gate` | Uses `git.base_commit` as loop base | Inbound (reads bolt.md) | YAML frontmatter | file |

## Data Flows

### Inbound
| Source | Data | Format | Frequency |
|--------|------|--------|-----------|
| Developer / skill step | Command arguments: ids, slugs, type, name, stage, summary, version | argv | per lifecycle step |
| `memory-bank/git.yaml` | Configuration `aidlc-git/v1` | YAML | per command |
| Artifacts | `requirements.md` and `bolt.md` frontmatter (`git:`, `requires_bolts`, status) | YAML frontmatter | per command |
| git / Orca | Refs, worktree list, merge state, Orca worktree records | text / JSON | per command |
| Bash guard / git hooks | Command line, commit message, push refs | hook JSON, files, stdin | per git call |

### Outbound
| Destination | Data | Format | Frequency |
|-------------|------|--------|-----------|
| Artifacts | `git:` blocks, inception and construction log entries | YAML frontmatter, Markdown | on branch creation and integration |
| git | Branches, worktrees, commits, merges, tags | git objects | per command |
| MR/PR files | Title and body | Markdown file | `intent finish`, `pr prepare` |
| Caller | Result and reason | text or `--json`, exit code | per command |

## Integration Points

### Orca CLI
- **Type**: subprocess behind an interface (fake in tests)
- **Authentication**: local runtime
- **Rate Limits**: none
- **Fallback**: `git worktree add` when `orca status` reports an unreachable runtime or `worktree_provider: git`
- **Known behavior**: `--name` does not set the branch name; the CLI renames the branch after verification (A1)

### Remote
- **Type**: git remote from `git.yaml`
- **Implicit use**: `git fetch --prune` only
- **Fallback**: offline → `id check` incomplete, `topic start` refuses without an up-to-date base

## Constraints

- No shell strings; every subprocess is an argv array (existing `src/shared/exec.ts`).
- Tests use temporary repositories with a bare local remote; no network.
- Destructive operations only after `git merge-base --is-ancestor`.

## Assumptions

- `core.hooksPath` is shared by all worktrees of the repository.
- Orca keeps tracking a worktree by path after its branch is renamed.
