---
stage: plan
bolt: supply-chain-audit-6d7e2dab
created: 2026-12-11T10:42:03Z
---

## Implementation Plan: supply-chain

### Objective
Make known vulnerabilities and mutable MCP/image references visible, and pin the SearXNG image by digest.

### Deliverables
- `Makefile`: target `audit` with `GOVULNCHECK_VERSION := v1.11.0`.
- `.claude/skills/aidlc-mcp-dependency-review/SKILL.md`: adaptation of ECC `skills/mcp-dependency-review/SKILL.md` (commit `b38be6a7`).
- `.claude/THIRD_PARTY_NOTICES.md`: ECC upstream path, adapted file row, ECC MIT license text.
- `deploy/compose.yaml`: `searxng/searxng:2026.10.15-b00212a83@sha256:ad273460b12390ab1ad9c6ea630dafed39045ab0b9096a85ca31f5246517c670`.

### Dependencies
- Network: Go module proxy, vuln.go.dev, npm registry, Docker Hub.

### Technical Approach
- `audit` runs govulncheck in the root module and in `bench/search`, then `npm audit` for the lockfile; every step runs, and the target exits non-zero if any step fails. It is not a prerequisite of `check` or `test`.
- The skill keeps the upstream static classification rules, rewritten for this repository and bound to its paths.
- The digest is the OCI index digest of the tag (multi-platform).

### Acceptance Criteria
- [ ] `make audit` covers both Go modules with the pinned govulncheck and the npm workspace.
- [ ] A finding gives a non-zero exit and prints the advisory id.
- [ ] `make audit` is not part of the integration suite (`make check`, `npm run check`).
- [ ] The skill classifies references without running them and carries the notices header.
- [ ] The compose image carries `@sha256:` of tag `2026.10.15-b00212a83` and the file validates.

### Model assignment
`models.pin: sonnet`: Codex Sol is unavailable; the developer chose Claude workers (coordinator supplement, 2026-12-11).

### Notes
- `npm audit` currently reports 17 advisories (13 moderate, 1 high, 3 critical), so `make audit` will exit non-zero. Dependency upgrades are outside the owned paths of the bolt.
- `docs/{en,ru}/research/installation.md` describe a tag-only pin; the documentation update belongs to `guards-docs-sync`.
