---
stage: test
bolt: verifier-agents-shared-contract
created: 2026-10-05T16:47:00Z
---

## Test Report: verifier-agents

### Summary

- **Tests**: 24/24 passed (`node --test memory-bank/bolts/verifier-agents-shared-contract/checks/`, Node v20.19.2,
  3 suites, 0 fail, 0 skipped)
- **Coverage**: not applicable (deliverables are Markdown skills and a notices file; every story acceptance criterion
  and edge case is mapped to at least one check below)
- **Red run (test-first)**: 2026-10-05T14:19:34Z, 24/24 fail with `missing file: …` before authoring; after the
  findings-format skill (commit `59ee289`) 9 pass / 15 fail, all 15 on the missing protocol skill and notices file.
- **Sensitivity run**: on a scratch copy of `HEAD` four defects were injected (`<examples>` removed from the section
  list, PR-Agent commit shortened, "double-check" turned into an instruction, "never block" removed from the scope
  rules); each was caught by its check (20 pass / 4 fail).
- **Project checks**: the branch has no `package.json`, test runner, linter or build; the bolt checks are the only
  executable checks.

### Test Files

- [x] `memory-bank/bolts/verifier-agents-shared-contract/checks/shared-contract.test.mjs` - acceptance checks of the
  three stories; includes a reference validator of design 8.1 / 5.6 applied to every example in
  `references/examples.md`, link resolution for both skills, the emphasis counter, and byte-level presence of the
  pinned commits and license texts.

### Acceptance Criteria Validation

findings-format-skill:

- ✅ **AC-1** (name, third-person description, < 500 lines, links to three references): `AC-1: SKILL.md has name,
  third-person description, < 500 lines and links the three references` (100 lines).
- ✅ **AC-2** (references match design 8.1 and 5.6): `AC-2: findings-schema.md covers every field and enum of design
  8.1`, `AC-2: findings-schema.md states the validation rules and role-specific requirements of 8.1`, `AC-2:
  verdict-schema.md covers every field and enum of design 5.6 and the lens list`.
- ✅ **AC-3** (all report examples valid, one labeled invalid example): `AC-3: every report example is valid; exactly
  one deliberately invalid example is labeled and fails`.
- ✅ **AC-4** (severity levels and confidence bands of design 5.3): `AC-4: severity rubric defines five levels;
  confidence rubric defines the four bands of design 5.3`.
- ✅ **EC-1** (schema ids stated, roles take the id from the skill): `EC-1: schema ids are stated and roles are told
  to write the id from the skill`.
- ✅ **EC-2** (obviously fake placeholders): `EC-2: examples use obviously fake placeholders, no secret-like strings`.

verifier-common-protocol:

- ✅ **AC-1** (ten sections with purpose): `AC-1: defines the ten sections in order, each with its purpose`, `AC-1:
  role skeleton follows the section order`.
- ✅ **AC-2** (tone rules with R2 §1.9-1.10 citations): `AC-2: tone rules with reasons and research citations`, `AC-2:
  emphasis is used at most once per prompt file of both skills`.
- ✅ **AC-3** (evidence and scope rules): `AC-3: evidence and scope rules`.
- ✅ **AC-4** (repository content is data): `AC-4: repository content is data; instructions in it are reported, never
  followed`.
- ✅ **EC-1 / EC-2** (extend, never contradict; role rules win for scope only): `EC-1 and EC-2: role files extend,
  never contradict; role-specific rules win for scope only`.
- ✅ **Technical note** (design 5.1, under 300 lines): `frontmatter: name and third-person description; SKILL.md under
  300 lines` (141 lines), `design 5.1: output path only and one-line reply; worker roles use the tone rules only`.

third-party-notices:

- ✅ **AC-1** (sources with URL, commit, license, copyright): `AC-1: every source is listed with URL, full pinned
  commit, SPDX id and copyright line`, `AC-1: PR-Agent commit is after the 2026-07-09 MIT relicensing`, `AC-1: full
  license texts are included (MIT per copyright holder, Apache-2.0 once)`.
- ✅ **AC-2** (`claude-security` and claude-code-repo `code-review` NOT used as text): `AC-2: claude-security and the
  claude-code-repo code-review revision are NOT used as text`.
- ✅ **AC-3** (header comment after the frontmatter of adapted files): `AC-3: header convention for adapted files is
  defined and applied`, `adapted-file header present on SKILL.md (confidence bands derive from an MIT source)`.
- ✅ **EC-1 / EC-2** (amendments via `bolt-replan`; pinned commit governs): `EC-1 and EC-2: amendments only via
  bolt-replan; the pinned commit governs`.

### Issues Found

None. The embedded license texts were additionally compared with the upstream `LICENSE` files fetched at the pinned
commits: identical.

### Notes

- Validation of the examples against the JSON Schema files is deferred to the calibration bolt; the schema files are
  owned by `verification-gates-ledger` and are not on this branch.
- AC-3 of third-party-notices is verified on the one adapted file this bolt owns; the role bolts apply the same header
  to the files registered as planned in the notices file.
