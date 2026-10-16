---
stage: plan
bolt: researcher-docs-guide
created: 2026-10-16T13:30:00Z
---

## Implementation Plan: researcher-docs-guide

### Objective

Document the researcher in English and Russian with identical content, and add a researcher section to both READMEs.

### Deliverables

- Story researcher-docs-bilingual: `docs/en/research/` and `docs/ru/research/` with the same eight files: `README.md`, `architecture.md`, `installation.md`, `tools.md`, `configuration.md`, `usage.md`, `operations.md`, `extending.md`.
- Story readme-researcher-section: section "Researcher" in `README.md` and `README.ru.md` (summary, install command, links), rows in the layout table, links in the documentation list.

### Sources

Facts are taken from the code (`internal/research/**`, `internal/setup`, `internal/agentdef`, `scripts/install.sh`, `deploy/`, `agents/researcher/`), `research/search-tool-decision.md` and `research/e2e/{scenario,results}.md`. Flags are checked against the built binary.

### Acceptance mapping

1. Same files and headings in both trees: checked by a script (heading levels, tables, code blocks per file).
2. Coverage: purpose, architecture, every `research_*` tool with schema, every config key, installation with SearXNG, decision summary and papers gap, adding a provider, usage in Claude Code and Codex CLI, benchmark rerun, rate limits and guard, operations.
3. README: identical section in both files with summary, install command and links.

### Constraints

Only owned paths change. Product names appear only as integration targets (Claude Code, Codex CLI) and in paths and command names.
