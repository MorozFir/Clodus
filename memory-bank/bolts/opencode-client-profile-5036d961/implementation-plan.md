---
stage: plan
bolt: opencode-client-profile-5036d961
created: 2026-12-15T08:44:44Z
---

## Implementation Plan: opencode-client

### Objective
Register client `opencode` in the catalogue and project config, discover only `opencode/*-free` models, launch it through Orca without effort.

### Deliverables
- Catalogue descriptor `opencode` with `list_filter`, `list_tier`, `probe_format`.
- Tier `free` in client profiles (validation, schema, discovery write).
- Probe of JSON-event output with error class recording.
- Tests and documentation of the descriptor keys (en, ru).

### Dependencies
- Orca launch builder and backend selection already support a client without effort and without subagent kind.

### Technical Approach
Descriptor-driven filter of listed ids into tier `free`; a profile with `free` does not need fast/standard/deep. Probe parses JSON lines only for `probe_format: json-events` and keeps the class name of the first error event.

### Acceptance Criteria
- [x] Stories opencode-client-profile AC-1..AC-4
- [x] Stories discover-free-models AC-1..AC-4
