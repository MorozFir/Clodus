---
stage: test
bolt: verification-docs-methodology
created: 2026-10-06T03:06:38Z
---

## Test Report: verification-docs

### Summary

- **Tests**: 49/49 passed (`node --test memory-bank/bolts/verification-docs-methodology/checks/`)
- **Coverage**: not applicable (documentation bolt; no source code changed)
- **Project checks**: `npm run check` exit 0 (typecheck, lint with zero warnings, format check, vitest 49 files /
  973 tests passed, `aidlc-sync verify` result OK)
- **Memory-bank scripts**: `artifact-validator.cjs` 0 issues; `status-integrity.cjs` reports only the intent status
  (see Issues Found)

Test-first evidence: the checks were committed before the documents; the first run gave 1 passed (detector self-test)
and 48 failed, all with `ENOENT` or "is missing" for the four documents. Mutation check after green: changing a heading
level, a code block line, a table row, a Russian inline code span, removing a stage name and adding a forbidden word
each turned at least one check red; restoring the files returned 49/49.

### Test Files

- [x] `memory-bank/bolts/verification-docs-methodology/checks/docs.test.mjs` - acceptance checks of both stories:
      en/ru parity, links, forbidden wording, path existence, methodology topics, vendoring topics and CLI conformance

### Acceptance Criteria Validation

Story `aidlc-methodology-guide`:

- ✅ **en/ru identical structure and content**: `methodology: same heading levels in the same order`,
  `methodology: code blocks byte-identical (diagrams: same shape)`, `methodology: same tables (count, rows, columns)`,
  `methodology: same inline code and links per section`.
- ✅ **Covers phases and roles, memory-bank layout, intent -> unit -> story -> bolt, bolt types and stages,
  checkpoints, scripts, symbolic ids and branch naming of CLAUDE.md §3-§4**: `phases and their entry points, phase
  definitions and skills`, `memory-bank layout follows memory-bank.yaml`, `intent -> unit -> story -> bolt with their
  frontmatter fields`, `every bolt type with every stage name of its definition file`, `checkpoints of inception,
  construction and operations`, `scripts with their options`, `symbolic ids of CLAUDE.md section 4 and the validator
  rule`, `Gitflow and work branch naming of CLAUDE.md section 3`.
- ✅ **Facts match R1 §4 and the patched files**: stage names read from `### Stage N:` headings of every bolt type
  file, skills read from `.specsmd/aidlc/skills/<phase>/`, structure and ownership read from `memory-bank.yaml`,
  validator regex read from `artifact-validator.cjs`, `every concrete path in code exists`; script behavior observed by
  running the scripts on this repository.
- ✅ **No agent/LLM/assistant/vendor-model wording**: `CLAUDE.md section 1: ... docs/en/aidlc/methodology.md`,
  `... docs/ru/aidlc/methodology.md`, detector self-test `the detector finds forbidden words in prose and standalone
  code`.
- ✅ **Edge case "upstream wording differs from patched files"**: the guide documents patched behavior (symbolic ids,
  installed paths, `bolt-plan.md` §7.2 collision check).

Story `vendoring-upgrade-guide`:

- ✅ **en/ru identical structure and content**: the four `vendoring: ...` parity checks.
- ✅ **Layout, manifest fields, mapping, each patch with rationale, all commands with examples, exit codes, upgrade
  procedure of design 9.2, failure-mode table**: `layout`, `every manifest field`, `mapping rules as recorded in the
  manifest`, `each patch with file, targets and rationale`, `all aidlc-sync commands and flags are documented`,
  `exit codes 0-6 with their names`, `upgrade procedure of design 9.2`, `failure-mode table of design 3.8`.
- ✅ **Known upstream issues (design 3.4) and warning against `npx specsmd install|uninstall`**: `known upstream issues
  not patched (design 3.4) and installer warning`.
- ✅ **Command examples match `aidlc-sync --help`**: `all aidlc-sync commands and flags are documented`, `documented
  aidlc-sync invocations use only flags known to the CLI`, `documented outputs of status, verify and patch list equal
  the built CLI` (status, verify, materialize --dry-run, doctor with versions normalized).
- ✅ **Edge case "conflict resolution walkthrough with diff3 markers"**: `worked conflict example with diff3 markers`;
  the example is the real output of `aidlc-sync upgrade --source dir` to a synthetic `v0.1.75` on a scratch clone,
  followed by a successful `--continue`.
- ✅ **No agent/LLM/assistant/vendor-model wording**: `CLAUDE.md section 1: ... docs/en/aidlc/vendoring.md`,
  `... docs/ru/aidlc/vendoring.md`.

### Issues Found

- `status-integrity.cjs`: `intents/verification-agents/requirements.md` is `units-defined`, expected `construction`
  (unit `verification-docs` is `in-progress` until bolt `verification-docs-loop` completes). The intent file is outside
  the ownership of this bolt; reported to the coordinator.
- Test oracle correction (approved by the coordinator, option A): the path existence check allows exactly three paths
  that cannot exist in the work tree: `vendor/specsmd/.lock` (exists only while a command runs), `.specsmd/skills/` and
  `.specsmd/bolt-types/` (old upstream paths replaced by the patch `stale-paths`).

### Notes

- Link targets `docs/*/verification/loop.md` are pages of this intent produced by bolt `verification-docs-loop`; the
  link check accepts the intent pages listed in design section 1.
