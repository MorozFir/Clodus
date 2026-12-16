# Project instructions

Methodology: AI-DLC (`.specsmd/aidlc/`). Project state: `memory-bank/`.

## Rules

- Standards of the project are in `memory-bank/standards/`; read them before changing code.
- Validation follows `memory-bank/policies/test-execution.md`.
- Personal settings live in `CLAUDE.local.md` (git-ignored); `agent_language` selects the interaction language.

## Git workflow

- Direct commits and pushes to protected branches are forbidden; changes reach them through MR/PR.
- Branch names, merge rules and commit rules are configured in `memory-bank/git.yaml`.
- Commit format: Conventional Commits, `<type>(<scope>): <summary>`.

## Identifiers

- Intent, unit, story and bolt identifiers are kebab-case slugs, never ordinal numbers.
- Check an identifier with `aidlc-git id check` before creating it.
