---
stage: test
bolt: verified-bolt-type-definition
created: 2026-10-05T16:41:48Z
---

## Test Report: verified-bolt-type

### Summary

- **Tests**: 29/29 passed (`node --test memory-bank/bolts/verified-bolt-type-definition/checks/`, Node v20.19.2)
- **Coverage**: not applicable (Markdown deliverables; every acceptance criterion and edge case has a check)
- **Red run** (before the artifacts existed): 26 failed, 3 passed (invariant guards: no existing bolt switched, no
  upstream file patched, only owned paths changed)
- **Control mutations**: 5 of 5 detected (see implementation walkthrough)

### Test Files

- [x] `memory-bank/bolts/verified-bolt-type-definition/checks/definition.test.cjs` - acceptance checks for the bolt
  type file, the four stage templates, the `CLAUDE.md` selection rule and path ownership

### Acceptance Criteria Validation

- ✅ **bolt-type-stages-and-checkpoints#AC-1**: `AC-1: output rules, metadata and five stage headings parsable like upstream types`
- ✅ **bolt-type-stages-and-checkpoints#AC-2**: `AC-2: every stage lists objective, ...`, `AC-2: stage activities follow design 4.4-4.6 and 4.9 in order`
- ✅ **bolt-type-stages-and-checkpoints#AC-3**: `AC-3: stage 4 round procedure and escalation options match design 4.7-4.8`
- ✅ **bolt-type-stages-and-checkpoints#AC-4**: `AC-4: final stage requires complete-check before bolt-complete.cjs`
- ✅ **bolt-type-stages-and-checkpoints#AC-5**: `AC-5: calm wording with reasons; must-never rules point to hook enforcement`
- ✅ **bolt-type-stages-and-checkpoints#AC-6**: `AC-6: a planned fixture bolt resolves to this type ...` plus the dry run below
- ✅ **bolt-type-stages-and-checkpoints#EC-1..EC-3**: `EC-1: Stage 1 allows DDD ...`, `EC-2: a resumed bolt starts with aidlc-gate status ...`, `EC-3: dashboard fallback ...`
- ✅ **design contract** (type file uses only design 7.1 commands/flags and design 5.2 role names; all loop phases named): `design contract: ...`
- ✅ **stage-artifact-templates#AC-1..AC-4**: frontmatter checks (4) and `AC-1 vc-01-plan ...`, `AC-2 vc-02-test-plan ... shaped as design 4.5`, `AC-2 ... parses as YAML` (js-yaml from `/usr/share/nodejs`, not skipped), `AC-3 vc-03 ... no code`, `AC-4 vc-04 ...`
- ✅ **stage-artifact-templates#EC-1..EC-2**: `EC-1: vc-01-plan states none ...`, `EC-2: ... flat criteria map ...`
- ✅ **bolt-type-selection-policy#AC-1..AC-3**: `AC-1: CLAUDE.md contains one bolt type selection rule`, `AC-2: a unit brief with default_bolt_type resolves ...`, `AC-3: the Overview explains ...`
- ✅ **bolt-type-selection-policy#EC-1..EC-2**: `EC-1: existing bolts are not switched ...`, `EC-2: upstream skills, agents and bolt types are not patched`
- ✅ **Ownership**: `only owned paths are changed on the work branch`, `CLAUDE.md change is limited to the bolt type rule`

### Dry Run: bolt-start with a planned fixture bolt (AC-6)

Performed in an isolated copy of `.specsmd/` (session scratch directory) with a fixture unit brief
(`unit_type: backend`, `default_bolt_type: tdd-verified-construction-bolt`) and a planned bolt
`sample-unit-parse` (`type: tdd-verified-construction-bolt`). The upstream skill steps were followed as written,
with a script doing the file reads and the frontmatter update:

- bolt-plan step 2: `default_bolt_type` read from the unit brief -> `tdd-verified-construction-bolt`
- bolt-start step 1: bolt `sample-unit-parse`, type `tdd-verified-construction-bolt`, status `planned`
- bolt-start step 2: loaded `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md`
  (572 lines); Metadata YAML parses: `bolt_type` tdd-verified-construction-bolt, `version` 1.0.0,
  `stages_count` 5; stages 1:Plan, 2:Test, 3:Implement, 4:Verify, 5:Report
- bolt-start steps 5-6: planned -> first stage; bolt file updated to `status: in-progress`, `current_stage: plan`
- bolt-start step 7: Stage Plan presented - Objective "Turn the stories into a verifiable plan: numbered criteria,
  scope, planned traceability and loop settings"; Activities 1 Initialise the loop ... 8 Load prior decisions;
  Expected output `vc-01-plan.md` with template `vc-01-plan-template.md` (exists); checkpoint CP-A text found

No upstream file was changed for the dry run. The session-level command `/specsmd-construction-agent` was not
started in a separate interactive session; the steps above follow the upstream skill text directly.

### Issues Found

None.

### Notes

- Gate commands, hooks and role definitions are referenced by name only; their behaviour is tested by the bolts that
  implement them (`verification-gates-*`, `verifier-agents-*`) and end to end by `verified-bolt-type-wiring`.
- The repository has no `package.json` on this branch yet, so there is no `npm run check` to run.
