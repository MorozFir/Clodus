---
stage: test
bolt: researcher-docs-guide
created: 2026-10-16T13:50:00Z
---

## Test Walkthrough: researcher-docs-guide

### Verification

- Both trees hold the same eight files; per file the number and levels of headings, tables and code blocks are equal.
- Relative links of the new pages and of both READMEs resolve (script check, 0 broken).
- CLI flags, command names and tool lists were compared with the output of the built `clodus` (`research`, `setup`, `agent`, `serve`).
- No assistant, model or provider-attribution wording outside integration targets, paths and command names.
- `make check`: see completion commit.
