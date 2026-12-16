---
unit: installer-package
intent: toolkit-installer-c6e56de3
phase: inception
status: stories-defined
unit_type: cli
default_bolt_type: simple-construction-bolt
created: 2026-12-16T13:40:00Z
updated: 2026-12-16T13:40:00Z
---

# Unit Brief: installer-package

## Purpose

npm package `clodus` with the Node front end `clodus`, the built `aidlc-*` tools and the project template set described by a template manifest.

## Scope

New workspace `integrations/installer/` (package name `clodus`), root `package.json` workspaces, template manifest.

## Assigned Requirements

FR-1

## Dependencies

none

## Stories

- package-layout (Must)
- template-manifest (Must)

Bolt type: `simple-construction-bolt` for all bolts of this intent (developer decision 2026-12-16).
