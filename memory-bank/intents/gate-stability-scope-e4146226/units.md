---
intent: gate-stability-scope-e4146226
phase: inception
status: units-decomposed
updated: 2026-10-14T13:48:21Z
---

# gate-stability-scope-e4146226 - Unit Decomposition

### Unit 1: stability-scope

**Description**: Rerun set of the stability step of the green gate and its documentation.

**Assigned Requirements**: FR-1, FR-2

**Stories**: stability-bolt-tests, document-stability-scope

**Dependencies**: none.

## Bolt Order

`stability-scope-bolt-tests-e4146226` -> `stability-scope-docs-e4146226`
- The documentation bolt overrides the type to `simple-construction-bolt`.
