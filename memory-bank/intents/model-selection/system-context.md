---
intent: model-selection
phase: inception
status: context-defined
updated: 2026-10-09T12:52:00Z
---

# model-selection - System Context

## System Overview

The intent adds model selection to the AI-DLC toolkit of Clodus:

1. **Configuration**: abstract tiers and effort, client profiles, a built-in stage catalogue, committed project rules
   and git-ignored personal settings.
2. **Resolution**: a deterministic CLI `aidlc-models` that turns (stage, bolt complexity, person, client) into a
   concrete client, model and effort, with constraints and availability fallback.
3. **Delegation and records**: AI-DLC orchestrators start each delegated stage on the resolved model through an Orca
   worker or a native subagent, hooks enforce the assignment of verification-loop roles, and every delegation is
   recorded with usage for cost and quality reporting.

Everything runs locally in a developer workspace (Orca IDE worktree); there is no server component and no provider
API is called by the toolkit itself: model calls are made by the client (Claude Code, Codex CLI, ...).

## Context Diagram

```mermaid
flowchart LR
  dev([Developer]) -->|edits personal settings| local[(memory-bank/model-selection.local.yaml<br/>git-ignored)]
  lead([Project maintainer]) -->|edits project rules| proj[(memory-bank/model-selection.yaml)]
  cat[(.specsmd/aidlc/model-catalog.yaml<br/>built-in stages, client profiles)] --> res
  proj --> res[aidlc-models CLI<br/>resolve / doctor / complexity / record / report]
  local --> res
  bolt[(memory-bank/bolts/*/bolt.md<br/>complexity, pin, frozen assignment)] <--> res
  sess[AI-DLC orchestrator session<br/>master / inception / construction] -->|resolve per stage| res
  sess -->|orca available| orca[Orca runtime<br/>worker-start --agent --model --effort]
  sess -->|otherwise| sub[Native subagent<br/>Claude Code Agent model + effort]
  orca --> clients[[Claude Code / Codex CLI / other Orca clients]]
  hook[aidlc-hook PreToolUse / SubagentStop] -->|enforce model of aidlc-* roles, capture usage| sub
  hook --> runs
  res -->|append| runs[(memory-bank/bolts/*/model-runs.jsonl)]
  runs --> res
```

## Actors

- **Developer** (human): runs AI-DLC sessions, keeps personal settings (client, executor, available models, personal
  overrides), may override the complexity level of a bolt with a reason.
- **Project maintainer** (human): owns project rules, constraints, forbidden models and the price table.
- **AI-DLC orchestrator** (system): master, inception and construction sessions; calls `aidlc-models resolve` before
  a delegation, starts executors, records outcomes.
- **Executors** (system): Orca workers on any supported client; native subagents of the current client; the main
  session itself for interactive stages.

## External Integrations

- **Orca runtime** (`orca` CLI): detection (`orca status`, `orca worktree current`) and delegation
  (`orca orchestration worker-start --agent <client> --model <id> --effort <level>`); outbound; argument arrays only.
- **Claude Code**: `Agent` tool with `model` alias and `effort`; hooks `PreToolUse` (matcher extended to `Agent`) and
  `SubagentStop` (transcript path for usage); subagent definitions in `.claude/agents/`.
- **Codex CLI and other clients**: reached through Orca workers; model ids and effort values come from client profiles.
- **specs.md upstream**: changes to upstream-named AI-DLC files go through recorded `aidlc-sync` patches; new files
  are overlay entries.

## Data Flows

### Inbound
- YAML: `model-catalog.yaml` (built-in), `model-selection.yaml` (project), `model-selection.local.yaml` (personal);
  validated against `aidlc-models/v1` schemas.
- `bolt.md` frontmatter: upstream `complexity` block, `models` block (level, risk, override, pin), legacy `executor`.
- Hook JSON from the client (tool input of `Agent`, subagent transcript path).

### Outbound
- JSON resolution result on stdout (client, model, effort, tier, deciding layers, clamp/fallback notes).
- Frozen assignment file `memory-bank/bolts/<id>/models/assignment.json` at bolt start.
- Append-only `model-runs.jsonl` records and the summary table in `bolt.md`.
- Hook decisions (allow with updated input, or deny with a reason).

## High-Level Constraints

- Deterministic: same inputs give byte-identical resolution output.
- No credentials in any settings file; no prompt content in run records.
- Backward compatible: without the new files existing bolts behave as today.
- Upstream compatibility: `aidlc-sync verify` stays green.
- No agent/LLM wording in code, comments, docs or commits outside agent-specific locations; bilingual comments and
  docs.
