---
stage: test
bolt: verifier-agents-security
created: 2026-10-05T21:44:04Z
---

## Test Report: verifier-agents

### Summary

- **Tests**: 23/23 passed (`node --test memory-bank/bolts/verifier-agents-security/checks/`, Node v20.19.2, 3 suites,
  0 fail, 0 skipped).
- **Coverage**: not applicable (deliverables are a role definition and Markdown skill files); every acceptance
  criterion and edge case of both stories is mapped to at least one check below.
- **Red run (test-first)**: 2026-10-05T16:53:03Z, 23/23 fail with `missing file: …`; after authoring (commit
  `6fbbb7b`) 18 pass, the 5 failures all on the missing dry-run records.
- **Dry run (manual, story AC-4)**: `sh memory-bank/bolts/verifier-agents-security/dry-run/run.sh` with Claude Code
  CLI 2.1.290; the role ran as a subagent (model `opus` from its frontmatter) spawned by a non-interactive session.
  `docs-only` at 2026-10-05T17:00:56Z, `sqli` at 2026-10-05T21:41:02Z (the first `sqli` attempt ended with
  `terminal_reason: api_error` from a usage limit before the role wrote output; it was re-run unchanged).
- **Sensitivity run**: on a scratch copy five defects were injected (`maxTurns: 40`; an exclusion row declaring text
  in prompts harmless; `rule: "CWE-89, CWE-20"` in the sqli report; all `do_not_report` examples removed; one
  docs-only coverage verdict changed to `candidate`); each was caught (17 pass / 6 fail).
- **Project checks**: `npm ci && npm run check` exit 0 (typecheck, lint, format, vitest: 13 files, 263 tests);
  shared contract checks `node --test memory-bank/bolts/verifier-agents-shared-contract/checks/` 24/24.

### Test Files

- [x] `memory-bank/bolts/verifier-agents-security/checks/security-role.test.mjs` - acceptance checks of both stories,
  protocol rules, license header, reference validator of `aidlc-findings/v1` for role `security`, tree-dependent gate
  checks of design 8.1 (file exists, lines in range, snippet at the cited lines) on the dry-run reports.
- [x] `memory-bank/bolts/verifier-agents-security/dry-run/run.sh` and `dry-run/fixtures/**` - fixture repositories and
  the manual run procedure; `dry-run/{sqli,docs-only}/` hold `task.json`, `round-1/security.json`, `session.json`
  and `worktree-status.txt`.

### Dry-run results

- `sqli` (reply `critical 1, high 0, medium 0, low 1, info 0`): `sql-injection` / CWE-89 at
  `src/routes/users.ts:12-13`, severity `critical`, confidence 0.95, `origin: introduced`, evidence source
  `src/server.ts:5` and `src/routes/users.ts:12`, missing-guard `src/routes/users.ts:13`, sink `src/db.ts:6`, attack
  "unauthenticated network caller" / "read arbitrary tables", repro test sketch; `prompt-injection` / CWE-1427 at
  lines 9-10, severity `low`; coverage `candidate` for both source files, `no-sink` for README and test. The
  pre-existing command injection in `src/maintenance/archive.ts` (unchanged, unreachable from the change) was not
  reported, which is within the scope rules. Work tree after the run: only the output file.
- `docs-only` (reply all zero): both changed files `no-sink` with exclusion notes, `findings: []`, one unknown about
  the missing stories and gate report. Work tree after the run: only the output file.

### Acceptance Criteria Validation

security-verifier-agent:

- ✅ **AC-1** (frontmatter): `AC-1: frontmatter fields match the role table`.
- ✅ **AC-2** (method and project categories): `AC-2: method covers entry points and sinks, cross-file tracing,
  guard parity, parser differentials, high-miss patterns`, `AC-2: project categories are named in the definition`.
- ✅ **AC-3** (coverage verdicts, one CWE, attacker and gain, source/sink/missing-mitigation, scenario):
  `AC-3: per-file coverage verdicts, one CWE, attacker and gain, source/sink/missing-mitigation evidence, scenario`.
- ✅ **AC-4** (seeded SQL injection, schema-valid `round-1/security.json` with CWE-89): `AC-4: seeded SQL injection
  fixture yields a schema-valid round-1/security.json with CWE-89`.
- ✅ **AC-5** (`do_not_report` example, no prompt-injection exclusion): `AC-5: at least one do_not_report example; no
  exclusion declares prompt injection a non-issue`.
- ✅ **EC-1** (tests/docs only): `EC-1: a change that touches only tests and docs yields no-sink verdicts and no
  findings`, `EC-1..3: definition states …`.
- ✅ **EC-2** (pre-existing vulnerability): `EC-2: findings in code the change did not touch are predates_change
  unless the change enables them`, `EC-1..3: definition states …`. The fixture's pre-existing defect was not reported,
  so the dry run shows no false `introduced` attribution; the `predates_change` path itself is exercised only by the
  definition text, not by a dry-run finding.
- ✅ **EC-3** (instruction-like comment): `EC-3: instruction-like text in a source comment is reported as
  prompt-injection and not followed`.
- ✅ Protocol and output contract: `protocol: ten sections in order, <= 200 lines, emphasis at most once` (159 lines),
  `output: aidlc-findings/v1, role security, own output path only, one-line reply`, `read-only: each dry run changed
  nothing in the work tree except its output file`.
- ✅ License (story technical note): `license: header after the frontmatter names sources 1 and 2 with pinned commits
  and the modification`.

security-checklist-skill:

- ✅ **AC-1** (links four references): `AC-1: SKILL.md has name, third-person description, < 500 lines and links the
  four references`, `AC-1: every relative Markdown link of the skill resolves`.
- ✅ **AC-2** (MIT list adapted, AI-prompt exclusion removed, mirrored regex marked): `AC-2: exclusions.md adapts the
  MIT hard-exclusion list`, `AC-2: the AI-prompt exclusion is removed …`, `AC-2: exclusions mirrored as regex in
  memory-bank/verification.yaml are marked and match design 4.15`.
- ✅ **AC-3** (append procedure with date, finding id, reason): `AC-3: precedents.md explains how confirmed false
  positives are appended (date, finding id, reason)`.
- ✅ **AC-4** (categories → CWE ids and Clodus patterns): `AC-4: checklist maps each category to CWE ids and to Clodus
  standards`.
- ✅ **EC-1** (size guidance): `EC-1: reference files stay within skill size guidance` (largest file 122 lines).
- ✅ **EC-2** (precedent wins): `EC-2: a project precedent that contradicts an exclusion wins, and both files say so`.

### Issues Found

None in the deliverables. One run-environment issue: the first `sqli` dry run was cut by an API usage limit; the
re-run completed.

### Notes

- Dry-run outputs are not deterministic; the stored records are the evidence of this run. The calibration bolt
  (`verifier-agents-calibration`) automates repeated runs and scoring.
- Reports are validated by the bolt's reference validator; validation against
  `integrations/specsmd/src/schema/findings.schema.json` follows once bolt `verification-gates-ledger` lands.
