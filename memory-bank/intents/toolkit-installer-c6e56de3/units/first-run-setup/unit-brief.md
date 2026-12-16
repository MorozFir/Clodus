---
unit: first-run-setup
intent: toolkit-installer-c6e56de3
phase: inception
status: complete
unit_type: cli
default_bolt_type: simple-construction-bolt
created: 2026-12-16T13:40:00.000Z
updated: 2026-12-16T13:40:00.000Z
---

# Unit Brief: first-run-setup

## Purpose

Master agent activation performs project setup and personal setup separately.

## Scope

Master agent definition and skills (patch set of the vendored base).

## Assigned Requirements

FR-6

## Dependencies

settings-overlay, doctor

## Stories

- split-setup-detection (Must)
- personal-setup-skill (Must)

Bolt type: `simple-construction-bolt` (instruction and documentation files only, CLAUDE.md section 7).
