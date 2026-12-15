---
intent: free-model-routing-5036d961
created: 2026-12-15T08:21:39Z
completed: null
status: in-progress
---

# Inception Log: free-model-routing

## Overview

**Intent**: route simplest delegated stages to free `opencode/*-free` models, fall back to the main client on limit
errors with a cooldown.
**Type**: brown-field (enhancement of model-selection)
**Created**: 2026-12-15

## Decisions

- 2026-12-15 CP1 (developer): scope = delegated AI-DLC stages only; criterion = complexity `low` + stage list;
  fallback = limit/availability error -> one re-run on the main client + cooldown (default 60 min, local state file);
  exclusions = security verification (plus TDD test/implementation stages, `min_tier: deep`).
- 2026-12-15 autonomy set to `autonomous` by the developer from the terminal.
- 2026-12-15 CP2: requirements approved. FR-2 refined afterwards: routing requires an Orca executor (OpenCode has no
  native subagent executor; `orca orchestration worker-start --agent opencode` supports model selection, not effort);
  default stage list `construction.worker` (non-TDD bolt types), `construction.spike.document`,
  `construction.tdd.report`.
- 2026-12-15 observed: `opencode run --format json` emits `{"type":"error","error":{"type":"provider.no-route",...}}`
  for an unavailable model; the exact class of a quota error is not observed yet and is settled by fixtures in bolt
  `free-routing-fallback-5036d961`.

## Artifacts

- requirements.md, system-context.md, units.md, 3 unit briefs, 8 stories, 4 bolts (sequential waves).
