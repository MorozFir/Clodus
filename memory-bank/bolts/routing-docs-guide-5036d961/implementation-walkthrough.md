---
stage: implement
bolt: routing-docs-guide-5036d961
created: 2026-12-15T10:30:00Z
---

## Implementation Walkthrough: routing-docs

### Summary

A new page documents free model routing in both languages with the same nine sections. The existing guide and README files link to it.

### Structure Overview

One page per language next to the existing model selection pages; sections follow the order of the routing step: configuration, rule, exclusions, fallback, cooldown, report, data handling, discovery.

### Completed Work

- [x] `docs/en/model-selection/free-routing.md` - English page
- [x] `docs/ru/model-selection/free-routing.md` - Russian page, same sections
- [x] `docs/en/model-selection/guide.md`, `docs/ru/model-selection/guide.md` - link in related documents
- [x] `README.md`, `README.ru.md` - entry in the model selection list

### Key Decisions

- **Separate page**: keeps `guide.md` and `configuration.md` unchanged in structure.

### Deviations from Plan

None.

### Dependencies Added

None.

### Developer Notes

Facts were taken from the sources under `integrations/specsmd/src/models/` and `src/run/`.
