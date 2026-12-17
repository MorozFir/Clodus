---
stage: test
bolt: installer-docs-guide-c6e56de3
created: 2026-12-16T21:30:00Z
---

## Test Walkthrough: installer-docs

Approved by coordinator (autonomous). Documentation-only change; per `memory-bank/policies/test-execution.md` only
diff, consistency and link checks, no runtime tests.

### Validation
- Link check: every relative link of `README.md`, `README.ru.md`, `docs/{en,ru}/install/*.md` and
  `docs/{en,ru}/research/installation.md` resolves to an existing file (grep of link targets, `ls` of the new trees).
- File sets: `docs/en/install` and `docs/ru/install` both hold `README.md`, `settings.md`, `doctor.md`.
- Headings: heading counts equal per file pair (10, 5, 5); table row counts equal per file pair (38, 15, 26).
- Content check against the code: options copied from the usage text of `main.ts`; exit codes from `EXIT`,
  `PROJECT_EXIT`, `DOCTOR_EXIT`; check ids from `doctor/checks.ts`; key table from `settings-overlay.ts`.
- Agent-mention check: the only matches in the guides are literal names of files, keys, commands and paths taken from
  the code (`CLAUDE.md`, `agent_language`, `/specsmd-master-agent`, `.claude/`, `agents/`).
- Not run: runtime tests, full suite (documentation only).

### Acceptance Criteria
- [x] install-docs AC-1, AC-2
