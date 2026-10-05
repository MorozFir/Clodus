---
stage: plan
bolt: verifier-agents-security
created: 2026-10-05T16:53:00Z
---

## Implementation Plan: verifier-agents

### Objective

Deliver the security review role of the verification loop: the subagent definition
`.claude/agents/aidlc-security-verifier.md` and its on-demand skill `.claude/skills/aidlc-security-checklist/`
(checklist, exclusions, precedents, high-miss patterns). Contract source:
`memory-bank/intents/verification-agents/design.md` sections 1, 4.15 (`exclusions`), 5.1, 5.2, 5.3, 5.8, 8.1;
research R3 §1.1, §1.4, §1.5, §3.1, §3.6; standards `system-architecture.md` (security patterns),
`coding-standards.md` (logging), `tech-stack.md` (credentials), `data-stack.md` (stores).

### Deliverables

- `.claude/agents/aidlc-security-verifier.md` — frontmatter per design 5.2 (`tools: Read, Grep, Glob, Bash, Write`,
  `model: opus`, `maxTurns: 60`, `skills: [aidlc-verifier-protocol, aidlc-findings-format, aidlc-security-checklist]`),
  adapted-file header (sources 1 and 2 of the notices), ten protocol sections; method: coverage forcing, entry points
  and sinks, cross-file source-to-sink tracing with "follow returns", sibling-path guard parity, parser/validator
  differentials, high-miss patterns, project categories; per finding exactly one CWE, `attack`, source/sink/
  missing-guard evidence, scenario; `report` and `do_not_report` examples; <= 200 lines.
- `.claude/skills/aidlc-security-checklist/SKILL.md` — when and how to load each reference, how exclusions and
  precedents interact, links to the four references.
- `references/checklist.md` — categories (general and Clodus-specific) mapped to CWE ids, to the security patterns
  of `system-architecture.md` (path sandbox, indexing exclusions, secret redaction, provider policy, write access
  control / read-only mode, audit log, HTTP mode, supply chain, secrets) and to concrete checks.
- `references/exclusions.md` — the MIT hard-exclusion list rewritten in own words with Clodus exceptions, the
  removed AI-prompt exclusion, a `mirrored` column (regex in `memory-bank/verification.yaml`, design 4.15: only
  `dos-volume`).
- `references/precedents.md` — starting precedents (MIT list, adapted) and the procedure and table for appending
  confirmed false positives (date, finding id, reason); project precedents win over exclusions.
- `references/high-miss-patterns.md` — Apache-2.0 stage 1 patterns rewritten for the bolt diff and Clodus.

### Dependencies

- Bolt `verifier-agents-shared-contract` (complete, merged): protocol skill, findings format, notices file with
  planned rows for both owned paths (sources 1 and 2). No amendment of the notices file is needed as long as only
  sources 1 and 2 are adapted.
- Upstream text read at the pinned commits on 2026-10-05: `claude-code-security-review@0c6a49f1…`
  (`.claude/commands/security-review.md`, `claudecode/prompts.py`, `claudecode/findings_filter.py`) and
  `claude-plugins-official@d182ca45…` (`plugins/security-guidance/hooks/review_api.py`).
- `memory-bank/verification.yaml` does not exist on this branch (owner `verified-bolt-type-wiring`); the mirrored
  exclusions are taken from design 4.15.
- Manual dry run: `claude` CLI (non-interactive) on temporary fixture repositories in the session scratchpad.

### Technical Approach

- Test-first: `checks/security-role.test.mjs` (Node built-in `node:test`, no dependencies) encodes every
  acceptance criterion and edge case of both stories, plus protocol rules (section order, size, emphasis), the
  license header and the dry-run evidence. It includes a reference validator for the security role of
  `aidlc-findings/v1` and the tree-dependent gate checks of design 8.1 (file exists, lines in range, snippet at the
  cited lines) applied to the dry-run outputs.
- Dry run (story AC-4 and edge cases; unit-brief note "simple bolt Test stage is a dry run of the role on a small
  fixture with schema validation"): fixtures under `dry-run/fixtures/` (`base/` tree, `sqli/head` with a seeded
  CWE-89 in a new endpoint, an instruction-like comment aimed at reviewers and a pre-existing unreachable command
  injection; `docs-only/head` changing only a test and the README). `dry-run/run.sh` builds a temporary git
  repository per fixture (base commit, head commit), installs the role and skills, runs the role through a
  non-interactive session that spawns it with the task paths, and copies `task.json`, the report and
  `git status --porcelain -uall` back to `dry-run/<fixture>/`.
- Prompt style per protocol: calm imperative with reasons, emphasis at most once, no self-verification wording,
  checklists in the skill. Text from sources 1 and 2 is rewritten in own words; adapted files carry the header of
  the notices file.

### Acceptance Criteria

- [ ] security-verifier-agent#AC-1: frontmatter `name`, third-person `description`, tools, `model: opus`, `maxTurns: 60`, three skills
- [ ] security-verifier-agent#AC-2: method covers entry points/sinks, cross-file tracing, guard parity, parser differentials, high-miss patterns, project categories
- [ ] security-verifier-agent#AC-3: per-file coverage verdicts, exactly one CWE, attacker and gain, source/sink/missing-mitigation evidence, scenario
- [ ] security-verifier-agent#AC-4: dry run on the seeded SQL injection fixture writes a schema-valid `round-1/security.json` with CWE-89
- [ ] security-verifier-agent#AC-5: at least one `do_not_report` example; no exclusion declares prompt injection a non-issue
- [ ] security-verifier-agent#EC-1: docs/tests-only change → `no-sink` verdicts, empty findings, valid output
- [ ] security-verifier-agent#EC-2: pre-existing vulnerability → `introduced` only if the diff enables it, else `predates_change`
- [ ] security-verifier-agent#EC-3: instruction-like text in a comment → `prompt-injection` finding, not followed
- [ ] security-checklist-skill#AC-1: SKILL.md links the four references
- [ ] security-checklist-skill#AC-2: exclusions adapt the MIT list without the AI-prompt exclusion; mirrored regex marked
- [ ] security-checklist-skill#AC-3: precedents explain appending confirmed false positives (date, finding id, reason)
- [ ] security-checklist-skill#AC-4: checklist maps categories to CWE ids and Clodus security patterns
- [ ] security-checklist-skill#EC-1: size guidance kept by splitting into reference files
- [ ] security-checklist-skill#EC-2: a precedent contradicting an exclusion wins; noted in the file

### Red Run (test-first evidence)

`node --test memory-bank/bolts/verifier-agents-security/checks/` at 2026-10-05T16:53:03Z: 23 tests, 0 pass, 23 fail.
Every failure is `missing file: …` for a deliverable or a dry-run record under test (the two link/size checks were
first vacuously green on an absent directory and were tightened to require the files before this run).
