---
intent: parallelisation-followups-93c27685
phase: inception
status: context-defined
updated: 2026-10-30T15:00:00Z
---

# parallelisation-followups-93c27685 - System Context

The intent changes the coordinator toolchain delivered by `parallelisation-44ef99e2`: `aidlc-gate`, `aidlc-run`,
`aidlc-git`, `aidlc-metrics`, `aidlc-models`, `aidlc-hook` (`integrations/specsmd`), the vendored flow in `.specsmd/`,
the bolt type `tdd-verified-construction-bolt` and the documentation in `docs/en` and `docs/ru`. No new external
system is introduced.

## Actors

- **Developer** (human): decides CP-C of a bolt, spec-wrong conflicts, scope changes; pushes and opens MR/PR.
- **Coordinator session** (agent session in the developer's terminal): drives inception, the bolt loop, `aidlc-run finish`, integrations.
- **Bolt worker** (Orca or subagent backend): executes one bolt in its worktree under the worker permission profile (`AIDLC_ROLE=worker`).
- **Verification roles** (security, functional, edge-case verifiers, refuters): run once per bolt after the green gate.

## External Systems

- **Git**: branches, worktrees, merge commits. Push stays human-only.
- **Orca runtime** (optional): `ask`/`reply`, worker start, retry keys. Risk: medium; only its handling in `aidlc-run` is in scope.
- **GitHub CLI** (human-only): `gh pr create --body-file`; body limit 65536 characters. Risk: low.

## Data Flows

### Inbound
- Deferred findings: `memory-bank/bolts/<bolt>-44ef99e2/verification/findings.json` (93 ids, listed in `requirements.md`).
- Bolt records, run records, event log, question events.

### Outbound
- Fixed tools and tests; settlement records in the implementation notes of each bolt.
- Bilingual documentation; merge request text for `dev`.

## Trust Boundaries

- Bolt worktree content is untrusted for the coordinator process: no executable of it runs in `aidlc-run finish`.
- Worker commands are checked at tool level (`AIDLC_ROLE=worker`); text guards are defense in depth.

## Context Diagram

```mermaid
C4Context
    title System Context - parallelisation-followups-93c27685
    Person(dev, "Developer", "Decides CP-C, opens MR/PR")
    System(coord, "Coordinator toolchain", "aidlc-gate, aidlc-run, aidlc-git, aidlc-metrics, aidlc-hook")
    System_Ext(git, "Git", "Branches, worktrees")
    System_Ext(orca, "Orca runtime", "Workers, ask/reply")
    System_Ext(gh, "GitHub CLI", "Pull request body limit")
    Rel(dev, coord, "Answers CP-C")
    Rel(coord, git, "Commits, integrates")
    Rel(coord, orca, "Starts workers, relays questions")
    Rel(dev, gh, "Creates pull request")
```
