---
intent: harness-guards-6d7e2dab
phase: inception
status: context-defined
updated: 2026-11-06T15:43:38Z
---

# harness-guards-6d7e2dab - System Context

The intent changes the coordinator toolchain in `integrations/specsmd` (`aidlc-hook`, `aidlc-git`, `aidlc-run`, `aidlc-gate`, `aidlc-models`), the Claude Code hook wiring in `.claude/settings.json`, the repository git hooks and the secret rules in `internal/research/guard`. No new service is introduced.

## Actors

- **Developer** (human): grants one MCP write call, skips a suite with a reason, decides checkpoints, pushes and opens MR/PR.
- **Coordinator session** (agent session in the developer's terminal): subject to the MCP deny rule; a grant applies only here.
- **Bolt worker** (Orca or subagent backend): subject to the deny rule, never receives a grant.
- **Verification roles**: read-only role runs, subject to the deny rule.

## External Systems

- **Claude Code** (host of the hooks): delivers `PreToolUse` input and honors `deny`. Risk: medium, a mod can override a block in a session without managed settings.
- **MCP servers** (GitLab, Atlassian, Notion, `clodus` and others): outbound tool calls, the subject of the rule. Risk: high.
- **Git**: merge commits, staged diffs, hooks. Risk: low.
- **gitleaks** (optional, pinned): second secret scanner when installed. Risk: low.
- **govulncheck, npm audit**: advisories over the network, only in `make audit`. Risk: low.
- **Orca runtime** (optional): carries the cost warning notification. Risk: low.

## Data Flows

### Inbound
- `PreToolUse` input with `tool_name`, `permission_mode` and, from v2.1.274, `mcp_server`.
- Policy, suite and threshold configuration in `memory-bank/`.
- Staged diffs, run records, checkpoint and question records.

### Outbound
- Hook decisions (`deny`, or no decision).
- Events: grants, cost warnings, suite results.
- Refusal messages that never hold a matched secret value.

## Trust Boundaries

- An agent session cannot be trusted to confirm its own write: a grant needs a human at the terminal.
- A bolt branch is untrusted when it reaches `aidlc-git integrate`: the suite runs on the merge commit of the topic branch, and protected configuration outside `owned_paths` is refused first.

## Context Diagram

```mermaid
C4Context
    title System Context - harness-guards-6d7e2dab
    Person(dev, "Developer", "Grants calls, decides checkpoints")
    System(tool, "aidlc toolchain", "Hooks, gates, git and run commands")
    System_Ext(cc, "Claude Code", "Runs sessions and hooks")
    System_Ext(mcp, "MCP servers", "External tools")
    System_Ext(git, "Git", "Merges and staged diffs")
    Rel(dev, tool, "Runs grant and skip commands")
    Rel(cc, tool, "PreToolUse input")
    Rel(tool, cc, "Decision")
    Rel(cc, mcp, "Allowed calls")
    Rel(tool, git, "Merge, suite, scans")
```
