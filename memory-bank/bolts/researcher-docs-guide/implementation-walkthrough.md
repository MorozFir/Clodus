---
stage: implement
bolt: researcher-docs-guide
created: 2026-10-16T13:40:00Z
---

## Implementation Walkthrough: researcher-docs-guide

### Summary

Wrote eight pages in each of `docs/en/research/` and `docs/ru/research/` and the researcher section of both READMEs.

### Structure

- `README.md`: purpose, page index, quick start, decision report link.
- `architecture.md`: components, request flow, selected tools per class with measured accuracy, papers gap, researcher definition.
- `installation.md`: `scripts/install.sh`, `clodus setup` (flags, answers file, changed files), provider catalog, credentials, self-hosted SearXNG.
- `tools.md`: each MCP tool with input and output, failure reasons, CLI group, `clodus setup`, `clodus agent`.
- `configuration.md`: every key of `research` and `security`, defaults, environment variables.
- `usage.md`: Claude Code, Codex CLI, direct CLI, report workflow, local-only operation.
- `operations.md`: rate limits and `research usage`, guard, report verification, audit and state, known limitations, troubleshooting.
- `extending.md`: adding a provider, benchmark rerun.

### Decisions

- The class key for papers is `paper` in the configuration (as in the code); the benchmark class name `papers` appears only in benchmark text.
- The Codex CLI end-to-end run is documented as pending; the procedure is referenced, not copied.
- Values are stated only where the code or the reports state them; the SearXNG start time (about 40 s) comes from the end-to-end results.

### Deviations

None.
