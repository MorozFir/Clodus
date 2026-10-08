---
stage: test
bolt: specsmd-vendoring-patch-set
created: 2026-10-06T02:44:00Z
---

## Test Report: specsmd-vendoring

### Summary

- **Acceptance checks**: `node --test memory-bank/bolts/specsmd-vendoring-patch-set/checks/` - 25/25 passed.
- **Red run first**: before any patch, 24 of 25 failed for the expected reasons (no patch history, placeholders
  present, validator rejecting symbolic names, stale paths, missing `name`, verify exit 4); the doctor check on an extra
  agent copy passed already (existing sync behaviour).
- **Project check**: `npm run check` exit 0 - typecheck, lint (zero warnings), format check, 694/694 tests
  (31 files), coverage all files 94.51% statements; final `aidlc-sync verify` result OK.
- **Real data**: `aidlc-sync verify` exit 0 (66 pristine files, tree `f668567`, 3 patches ok, drift 0);
  `aidlc-sync doctor` exit 0; validator naming errors 80 -> 2 (`.gitkeep` placeholders only).

### Test Files

- [x] `memory-bank/bolts/specsmd-vendoring-patch-set/checks/patch-set.test.mjs` - acceptance criteria and edge cases of
  the three stories, repository verify/materialize, scratch-repository doctor and upgrade runs (temporary git
  repositories in `os.tmpdir()`, no network).

Two corrections of the check script during the run, neither weakening an assertion: the patch section splitter now
starts sections at the `diff --git` header (it had attached the next header to the previous section); the upgrade edge
case reads the dry-run plan status (`empty`) and asserts `dropped_patches` on the real upgrade, which is where the tool
reports dropped patches.

### Acceptance Criteria Validation

symbolic-ids-patch:
- ✅ Capture first: `AC1: the existing memory-bank.yaml edit is captured first, before any other change` - first
  commit of `symbolic-ids.patch` (`67eb4dc`) has the single target `memory-bank.yaml`, result sha256 equal to the file
  before the bolt, no other `.specsmd/`/`.claude/` change.
- ✅ No `{NNN}`/`{UUU}`/`{SSS}`/`{BBB}`/`3-digit`: `AC2: ... 24 files of R1 §3`, `AC2 (extended): ... whole
  materialized tree`, edge `numeric example names are rewritten ...`, `inception-agent bolt path and bolt-template id`.
- ✅ `bolt-plan.md` §7.2: `AC3: bolt-plan.md §7.2 instructs symbolic bolt ids and the collision check`.
- ✅ Validator: `AC4: validator regexes accept kebab-case symbolic names`, `AC4: validator on this repository reports no
  naming error ...`, `symbolic and legacy 001-x names pass, invalid names still fail`.
- ✅ Verify + manifest entry: `AC5: manifest entry has summary, rationale CLAUDE.md section 4 and all targets`,
  `verify exits 0 ...`; edge `bolt-complete.cjs changes are comment lines only`.

stale-paths-patch:
- ✅ `AC1: every backtick path in command and agent copies exists in the repository`, `AC1: stale prefixes are gone`.
- ✅ `AC2: construction command plans bolts with the inception bolt-plan skill`.
- ✅ `AC3: operations-agent.md references neither menu.md nor rollback.md, and its paths exist`.
- ✅ `AC4: stale-paths is recorded after symbolic-ids with summary, rationale and targets`; edge `the command and agent
  copies receive identical hunks`; illustrative `{unit}/deployment/` named in the summary.

agent-frontmatter-patch:
- ✅ `AC1: each agent copy has name = file name and the original description`.
- ✅ `AC2: command and agent copies differ only by the frontmatter name line`.
- ✅ `AC3: doctor reports no .claude/agents file with a missing name, and passes`; `patch order is symbolic-ids,
  stale-paths, agent-frontmatter`.
- ✅ Edge `upstream adding the same name line makes agent-frontmatter empty and it is dropped` (dry run: `empty`; real
  upgrade: `dropped_patches: [agent-frontmatter]`, verify 0); edge `a new agent copy without name is flagged by doctor`.

Repository: `materialize without --force reports nothing to change`.

### Issues Found

None in the patches. Known residue: validator `.gitkeep` errors (not artifact names, outside this bolt's paths).
