---
id: discover-free-models
unit: opencode-client
intent: free-model-routing-5036d961
status: complete
priority: must
created: 2026-12-15T08:21:39.000Z
assigned_bolt: opencode-client-profile-5036d961
implemented: true
---

# Story: discover-free-models

Requirement: FR-1

## User Story

As a developer, I want discovery to record only free OpenCode models, so that routing never selects a paid model.

## Acceptance Criteria

- [ ] **AC-1**: Given `opencode models` output with paid and `-free` ids, when `aidlc-models discover --client opencode` runs, then `clients.opencode.tiers.free.models` lists exactly the `opencode/*-free` ids in output order.
- [ ] **AC-2**: Given `--probe`, when a free model answers the probe, then it is kept with `probe: ok`; a model whose probe returns a JSON error event is recorded with `probe: failed` and the error class.
- [ ] **AC-3**: Given `opencode` is not on PATH or exits non-zero, when discovery runs, then it reports the client as unavailable, writes nothing for `opencode` and exits with the existing unavailable exit code.
- [ ] **AC-4**: Given non-free entries (`opencode/big-pickle`, `anthropic/*`), when discovery runs, then none of them appears in tier `free`.
