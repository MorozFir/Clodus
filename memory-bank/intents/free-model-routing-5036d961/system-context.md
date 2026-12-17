---
intent: free-model-routing-5036d961
phase: inception
status: draft
created: 2026-12-15T08:21:39Z
updated: 2026-12-15T08:21:39Z
---

# System Context: free-model-routing-5036d961

## Actors

- **Developer** (Human): enables `free_routing` in `memory-bank/model-selection.yaml`, reads resolve output and the
  usage report.
- **Coordinator session** (System): runs `aidlc-run start` / `aidlc-models resolve`, launches bolt workers, observes
  their end state.
- **Bolt worker** (System): Orca worker started with `--agent <client> --model <id>`; on routing it is the `opencode`
  agent with an `opencode/*-free` model.

## External Systems

- **OpenCode CLI** (`opencode`, observed v2.2.7): `opencode models` lists ids (free ids end with `-free`);
  `opencode run -m <provider/model> --format json` prints JSON events; errors arrive as
  `{"type":"error","error":{"type":"provider.<class>","message":"..."}}` (observed `provider.no-route` for an unknown
  model). Outbound, subprocess, argument array. Risk: Medium (free tier limits, provider may log requests).
- **OpenCode free model provider** (`opencode/*`): reached only through the CLI. Risk: Medium (availability, quota).
- **Orca** (`orca orchestration worker-start --agent opencode --model <id>`): supported agent id; OpenCode model
  selection requires an existing worktree and does not accept `--effort`. Risk: Low.

## Data Flows

### Inbound

- `opencode models` output (text lines) → discovery filters `-free` ids → `clients.opencode.tiers.free`.
- Worker end state and last output / JSON error events → limit-error classifier (`limit`, `unavailable`, `other`).

### Outbound

- Bolt brief and repository content of routed bolts → free model provider (subject to the existing outbound secret
  scan; never for excluded stages).
- `memory-bank/model-selection.state.yaml` (git-ignored): `opencode.blocked_until`, last reason.
- Run records (`model-runs`) and usage report: client, model, attempt, fallback reason.

## Context Diagram

```mermaid
C4Context
    title System Context - free-model-routing
    Person(dev, "Developer", "Configures free_routing")
    System(models, "aidlc-models / aidlc-run", "Resolution, routing, fallback, cooldown")
    System_Ext(orca, "Orca", "Starts bolt workers")
    System_Ext(oc, "OpenCode CLI", "opencode run / models")
    System_Ext(free, "Free model provider", "opencode/*-free")
    System_Ext(main, "Main client", "claude-code / codex")
    Rel(dev, models, "Configures, reads reports")
    Rel(models, orca, "worker-start --agent")
    Rel(orca, oc, "Launches")
    Rel(oc, free, "Requests")
    Rel(orca, main, "Fallback launch")
```
