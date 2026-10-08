---
intent: verification-agents
phase: inception
status: context-defined
updated: 2026-10-05T13:50:00Z
---

# verification-agents - System Context

## System Overview

The intent adds two capabilities to the Clodus repository:

1. **Vendored AI-DLC base**: a pristine copy of the upstream specs.md AI-DLC flow, a provenance manifest, a recorded
   patch set and a sync tool that materializes and upgrades the installed AI-DLC files.
2. **Verified construction**: a test-first bolt type whose verify/fix loop is executed by isolated worker and
   verifier subagents and controlled by deterministic gates, a findings ledger and hooks.

Everything runs locally inside a developer workspace (Orca IDE worktree) driven by a Claude Code session; there is
no server component.

## Context Diagram

```mermaid
flowchart LR
  dev([Developer / bolt owner]) -->|checkpoints CP-A/B/C, escalations| cs[Construction session<br/>orchestrator]
  orca([Orca coordinator]) -->|dispatches bolts to worktrees| cs
  cs -->|spawn, paths only| ta[aidlc-test-author]
  cs -->|spawn| im[aidlc-implementer]
  cs -->|spawn in parallel| sv[aidlc-security-verifier]
  cs -->|spawn in parallel| fv[aidlc-functional-verifier]
  cs -->|spawn in parallel| ea[aidlc-edge-case-auditor]
  cs -->|spawn per finding/lens| rf[aidlc-finding-refuter]
  cs -->|run| gate[aidlc-gate CLI]
  hooks[aidlc-hook via .claude/settings.json] -->|allow / deny / block| cs
  hooks --> ta & im & sv & fv & ea & rf
  gate -->|read/write| mb[(memory-bank/bolts/*/verification)]
  gate -->|run| tools[[go / npm / vitest / golangci-lint / git]]
  cs -->|final step| bc[bolt-complete.cjs<br/>upstream]
  sync[aidlc-sync CLI] -->|materialize, upgrade| specs[(.specsmd/aidlc, .claude/*/specsmd-*)]
  sync -->|read| vendor[(vendor/specsmd)]
  sync -->|fetch| upstream[(github.com/fabriqaai/specs.md<br/>npm specsmd)]
```

## External Integrations

- **Upstream specs.md repository** (`https://github.com/fabriqaai/specs.md`): source of the pristine AI-DLC flow;
  accessed only by `aidlc-sync upgrade --source git`.
- **npm registry** (`specsmd` package): optional provenance cross-check (`gitHead`, tarball checksum).
- **Claude Code**: executes the construction session and subagents; provides hooks (`PreToolUse`, `SubagentStop`,
  `Stop`, `SessionStart`) and subagent definitions in `.claude/agents/`.
- **Toolchains**: Go (`go test -json`, `golangci-lint`), Node/TypeScript (`tsc`, `eslint`, `vitest`), git
  (`merge-file`, `write-tree`, `diff`).
- **Orca IDE**: dispatches inception/construction work to worktrees per the Gitflow rules of `CLAUDE.md` §3.

## High-Level Constraints

- Upstream-named files change only via recorded patches; the loop is an additive overlay.
- TypeScript only for specs.md-coupled tooling; minimal runtime dependencies; Node `>=20.19`.
- No agent/LLM wording in code, comments, docs, commits; bilingual comments and docs.
- Symbolic ids for intents, units, stories, bolts; findings use content fingerprints.
- Human checkpoints remain the final authority (CP-A plan, CP-B tests, CP-C report, escalations).

## Key NFR Goals

- Deterministic, idempotent, atomic gate and sync commands.
- Hooks are fast (< 300 ms p95) and inert when no verified bolt is active.
- Locked tests cannot be changed unnoticed; verifiers cannot write outside their output files.
- Bounded loop: every verified bolt reaches `done` or a human escalation within `max_rounds`.
