---
intent: free-model-routing-5036d961
created: 2026-12-15T08:21:39Z
completed: 2026-12-15T08:27:20Z
status: complete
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

- 2026-12-15 CP3: developer kept `tdd-verified-construction-bolt` for the three code bolts (CLAUDE.md section 7).
- 2026-12-15 scope change (developer): add verifier registry, per-bolt verifier selection and a skill that creates
  new verifiers. FR-8, FR-9, unit `verifier-registry`, stories custom-verifier-registry, verifier-selection,
  verifier-create-skill; bolts `verifier-registry-selection-5036d961` (tdd, high, risk security+public-interface) and
  `verifier-registry-create-skill-5036d961` (simple, low). `required_roles` default `[security]`.
- 2026-12-15 developer: bolts of unit `verifier-registry` run as `simple-construction-bolt` (type override in
  `verifier-registry-selection-5036d961/bolt.md`; no TDD gate, targeted tests, full suite at the intent boundary).
- 2026-12-15 developer: all bolts of the intent run as `simple-construction-bolt` (supersedes the CP3 TDD decision
  for `opencode-client-profile`, `free-routing-resolve`, `free-routing-fallback`).

## Summary

- **Functional Requirements**: 9
- **Non-Functional Requirements**: 3 groups (security and data handling, reliability, compatibility)
- **Units**: 4
- **Stories**: 11
- **Bolts Planned**: 6

## Ready for Construction

- [x] All requirements documented
- [x] System context defined
- [x] Units decomposed
- [x] Stories created for all units
- [x] Bolts planned
- [x] Human review complete

## Next Steps

1 - **construction**: first bolt `opencode-client-profile-5036d961`

## Artifacts

- requirements.md, system-context.md, units.md, 3 unit briefs, 8 stories, 4 bolts (sequential waves).

## Intent Boundary Verification

- 2026-12-15, topic branch at 130712fd, all 6 bolts integrated.
- `npm run typecheck -w integrations/specsmd`: exit 0. `npm run lint -w integrations/specsmd`: exit 0.
- `npx vitest run --maxWorkers=2` in `integrations/specsmd` (TMPDIR=/tmp/claude-1000/suite): 521 files, 6358 passed,
  1 failed, 1 skipped. The failure `src/run/findings-r1.test.ts` f-ed8fdc8a2100 asserts that the launch JSON has no
  word `claude`; the word came from the TMPDIR path of the run (environment artifact, no code defect).
- Rerun of `src/run/findings-r1.test.ts` with TMPDIR=/tmp/aidlc-suite-tmp: 10/10 passed.
- Not run: end-to-end execution of skill `aidlc-verifier-create`; a live `opencode` quota error (classifier covered by
  fixtures only).
