---
unit: opencode-client
intent: free-model-routing-5036d961
phase: inception
status: complete
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-12-15T08:21:39.000Z
updated: 2026-12-15T08:21:39.000Z
---

# Unit Brief: opencode-client

## Purpose

Register `opencode` as a client of model selection so that resolution, discovery and Orca launch can use `opencode/*-free` models.

## Scope

Catalogue descriptor in `.specsmd/aidlc/model-catalog.yaml` (`executor_kinds: [orca]`, `orca_agent: opencode`, no effort mapping, `list_command: [opencode, models]`, probe through `opencode run -m {model} --format json`), tier `free` in the config scales, discovery filter on the `-free` suffix, Orca launch without `--effort` for this client. Out of scope: routing decisions (unit `free-routing`).

## Assigned Requirements

FR-1

## Stories

- opencode-client-profile (Must)
- discover-free-models (Must)

## Dependencies

None. Requires `opencode` on PATH only at run time; absence disables the client without error.
