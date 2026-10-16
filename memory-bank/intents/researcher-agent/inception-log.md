---
intent: researcher-agent
created: 2026-10-09T11:52:54Z
completed: 2026-10-09T12:12:45Z
status: complete
---

# Inception Log: researcher-agent

## Overview

**Intent**: Researcher agent with search tools selected by a measured comparison of accuracy, cost and justification.
**Type**: green-field
**Created**: 2026-10-09T11:52:54Z

## Artifacts Created

| Artifact | Status | File |
|----------|--------|------|
| Requirements | ✅ | requirements.md |
| System Context | ✅ | system-context.md |
| Units | ✅ | units.md, units/{unit}/unit-brief.md (7) |
| Stories | ✅ | units/{unit}/stories/*.md (35) |
| Bolt Plan | ✅ | memory-bank/bolts/{bolt-id}/bolt.md (13) |

## Summary

| Metric | Count |
|--------|-------|
| Functional Requirements | 14 |
| Non-Functional Requirement groups | 4 |
| Units | 7 |
| Stories | 35 |
| Bolts Planned | 13 |

## Units Breakdown

| Unit | Stories | Bolts | Priority |
|------|---------|-------|----------|
| clodus-skeleton | 4 | 1 | Must |
| search-benchmark | 5 | 2 | Must |
| research-gateway | 11 | 5 | Must |
| research-report | 3 | 1 | Must |
| researcher-agent | 5 | 2 | Must |
| research-installer | 5 | 1 | Must |
| researcher-docs | 2 | 1 | Must |

## Decision Log

| Date | Decision | Rationale | Approved |
|------|----------|-----------|----------|
| 2026-10-09T11:52:54Z | Tools exposed via `clodus` MCP server, agent definition client-neutral | Developer requires work beyond Claude Code; system-architecture standard places capabilities in `clodus` MCP; required by FR-5..FR-7 | Yes (Checkpoint 3) |
| 2026-10-09T11:52:54Z | Paid providers optional, keyless baseline mandatory | Developer answer to Checkpoint 1 question 3 | Yes |
| 2026-10-09T11:52:54Z | Token consumption not a selection criterion | Developer answer to Checkpoint 1 question 8 | Yes |
| 2026-10-09T11:58:00Z | Parallel execution via Orca orchestration; code and tests written by Sonnet workers | Developer instruction during Checkpoint 1 | Yes |
| 2026-10-09T12:20:00Z | Second client for portability: Codex CLI | Developer answer, Checkpoint 2 | Yes |
| 2026-10-09T12:20:00Z | SearXNG self-hosted and third-party providers selected in the installation script | Developer answer, Checkpoint 2 | Yes |
| 2026-10-09T12:40:00Z | Benchmark harness as separate Go module `bench/search/`, spike-bolt type | Independent of the clodus skeleton; runs in parallel with it; not shipped | Yes (Checkpoint 3) |
| 2026-10-09T12:40:00Z | Only adapters selected by the decision report are implemented | Economy: no code for rejected candidates | Yes (Checkpoint 3) |
| 2026-10-10T13:00:00Z | Free search only, self-hosted first; free public APIs incl. free keys and Context7 free tier allowed; paid plans, trials and other hosted free tiers excluded | Developer decision | Yes |
| 2026-10-10T13:00:00Z | Self-hosted benchmark candidates: SearXNG, Crawl4AI, Firecrawl self-hosted (AGPL-3.0, separate service) | Developer decision | Yes |
| 2026-10-10T13:00:00Z | Cost accounting and budgets replaced by rate-limit accounting for free public APIs | Developer decision | Yes |
| 2026-10-10T13:30:00Z | Semantic Scholar excluded from candidates and providers | Developer decision | Yes |
| 2026-10-11T00:00:00Z | Decision report approved: web SearXNG+local; docs DeepWiki, Context7, SearXNG; code DeepWiki, GitHub; papers arXiv, SearXNG (gap); Crawl4AI/Firecrawl/OpenAlex/Crossref not in first release; gap threshold 50% | Benchmark run 20261010T173330Z-dac3ad, agreement 94% | Yes |

## Scope Changes

| Date | Change | Reason | Impact |
|------|--------|--------|--------|
| 2026-10-09T12:20:00Z | Added FR-13 installation script and FR-14 clodus skeleton | Checkpoint 2 answers; no Go module exists | +2 units, +9 stories, +2 bolts |

## Ready for Construction

**Checklist**:
- [x] All requirements documented
- [x] System context defined
- [x] Units decomposed
- [x] Stories created for all units
- [x] Bolts planned
- [x] Human review complete (Checkpoint 3 approved 2026-10-09T12:12:45Z)

## Next Steps

1. Begin Construction under Orca orchestration; code and tests by Sonnet workers.
2. Wave 1 in parallel: `clodus-skeleton-foundation` and `search-benchmark-harness`.
3. Execute: `/specsmd-construction-agent --unit="clodus-skeleton" --bolt-id="clodus-skeleton-foundation"`

## Dependencies

1. clodus-skeleton-foundation | search-benchmark-harness
2. research-gateway-routing | search-benchmark-decision
3. research-gateway-guard | research-gateway-budget | research-report-contract | research-gateway-keyless-providers
4. research-gateway-paid-providers | researcher-agent-definition
5. research-installer-setup
6. researcher-agent-integration
7. researcher-docs-guide
| 2026-10-10T13:00:00Z | Free search only, self-hosted first | Developer decision | Removed bolts research-gateway-budget, research-gateway-paid-providers and 5 stories; added bolts research-gateway-rate-limits, research-gateway-self-hosted-backends and 6 stories; FR-2, FR-4, FR-6, FR-13 rewritten |
| 2026-10-10 | Added bolt research-gateway-fetch-charset | research-gateway-routing reached its round limit with open charset/truncation findings | +1 story, +1 bolt |
