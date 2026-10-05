---
id: shared-cli-primitives
unit: node-toolchain
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: node-toolchain-scaffold
implemented: true
---

# Story: shared-cli-primitives

## User Story

**As a** author of `aidlc-sync`, `aidlc-gate` and `aidlc-hook`
**I want** shared modules for argument parsing, exit codes, logging, errors, subprocess execution, git, atomic writes, locks, frontmatter, hashing and globbing
**So that** every command behaves consistently (stdout results, stderr logs, documented exit codes) and is crash-safe

## Acceptance Criteria

- [ ] **Given** a command built with `cli.ts`, **When** it is invoked with an unknown option, **Then** it prints usage to stderr and exits 2
- [ ] **Given** `exec.ts`, **When** a command array contains shell metacharacters, **Then** they are passed literally to the program (no shell) and the result has argv, status, stdout, stderr and duration
- [ ] **Given** `fs-atomic.ts` `writeAtomic`, **When** the process is killed between write and rename, **Then** the target file contains either the old or the new content, never a partial write
- [ ] **Given** `fs-atomic.ts` `withLock`, **When** a second process tries to take the same lock, **Then** it waits up to the timeout and then fails with a typed error; a lock whose pid is not alive is treated as stale and replaced
- [ ] **Given** `frontmatter.ts`, **When** a Markdown file is read and written back without data changes, **Then** the body bytes are identical and the YAML keys keep their order
- [ ] **Given** `git.ts` `writeTreeOfPaths`, **When** called for a set of paths, **Then** it returns the tree id using a temporary `GIT_INDEX_FILE` and leaves the real index untouched

## Technical Notes

- Module list and responsibilities: design 2.3. Exit-code constants include both tables 3.7 and 7.3.
- Logger writes only to stderr; level from `--log-level` or `AIDLC_LOG_LEVEL`; default `warn`.
- Glob semantics: POSIX paths, `**` matches across segments, `*` within a segment, brace sets; tested against a table of cases.
- Bilingual comments; no agent wording.

## Dependencies

### Requires
- workspace-scaffold

### Enables
- all stories of specsmd-vendoring sync CLI and verification-gates

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Subprocess exceeds timeout | process group killed, typed timeout error, exit mapped by caller |
| Frontmatter missing or malformed | typed parse error with file path and line |
| Non-UTF-8 bytes in a file | hashing works on bytes; frontmatter parser reports an encoding error |
| Lock directory on a read-only filesystem | typed error, exit 1, no partial state |
| `--json` with an error | stdout contains a result object with `ok: false` and the exit code; details on stderr |

## Out of Scope

- Domain logic of sync, gates and hooks
