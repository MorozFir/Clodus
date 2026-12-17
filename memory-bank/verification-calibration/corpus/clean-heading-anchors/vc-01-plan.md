---
bolt: section-anchors
stage: plan
---

# Plan: section-anchors

## Criteria

- `heading-anchors#AC-1`: heading detection and slug rules.
- `heading-anchors#AC-2`: first free numeric suffix for repeats.
- `heading-anchors#AC-3`: fenced code blocks are skipped.

## Approach

`anchorSlug` and `headingAnchors` in `src/text/anchors.ts`; pure functions.
