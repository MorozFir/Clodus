---
id: third-party-notices
unit: verifier-agents
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00Z
assigned_bolt: verifier-agents-shared-contract
implemented: true
---

# Story: third-party-notices

## User Story

**As a** maintainer responsible for licensing
**I want** `.claude/THIRD_PARTY_NOTICES.md` listing every adapted prompt source with URL, pinned commit, license and modification statement
**So that** MIT and Apache-2.0 obligations are met and proprietary sources are excluded

## Acceptance Criteria

- [ ] **Given** the notices file, **When** it is read, **Then** it lists `claude-code-security-review` (MIT, `0c6a49f1fa56`), `claude-plugins-official` `security-guidance`, `pr-review-toolkit`, `code-review` (Apache-2.0, `d182ca456ca0` or the commit actually used), BMAD-METHOD `bmad-code-review` (MIT, `8f2c13dd0e00`), spec-kit (MIT, `508f7cddadfe`), PR-Agent (MIT, a post-2026-07-09 commit) with full license texts or SPDX ids plus copyright lines
- [ ] **Given** the notices file, **When** it is read, **Then** it states that `claude-security` and the claude-code-repo `code-review` revision are NOT used as text
- [ ] **Given** an adapted role or skill file, **When** its header is read, **Then** an HTML comment after the frontmatter names the source, license and that the file was modified

## Technical Notes

- Design 5.8; research R3 §0, §3.7.

## Dependencies

### Requires
- None

### Enables
- security-verifier-agent
- functional-verifier-agent
- edge-case-auditor-agent

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| A later bolt adapts an additional source | it must go through bolt-replan to amend this file (ownership) |
| Source license changes upstream later | pinned commit governs |

## Out of Scope

- Legal review
