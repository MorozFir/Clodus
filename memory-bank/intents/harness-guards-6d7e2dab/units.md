---
intent: harness-guards-6d7e2dab
phase: inception
status: units-defined
updated: 2026-11-06T15:43:38Z
---

# harness-guards-6d7e2dab - Unit Decomposition

## Requirement-to-Unit Mapping

- **FR-1** MCP tool policy -> `tool-guards`
- **FR-2** Enforcement of MCP writes -> `tool-guards`
- **FR-3** One-shot grant by a human -> `tool-guards`
- **FR-10** Protection of linter and type-check configuration -> `tool-guards`
- **FR-4** Suite after each integration -> `integration-suite`
- **FR-5** Suite before the MR -> `integration-suite`
- **FR-19** Hardening of the integration suite -> `integration-suite`
- **FR-20** Stable model discovery property test -> `integration-suite`
- **FR-6** Secret scan of commits -> `commit-scans`
- **FR-11** Invisible Unicode scan -> `commit-scans`
- **FR-12** Personal path scan -> `commit-scans`
- **FR-7** Cost warning per bolt -> `cost-visibility`
- **FR-8** Cache metrics in the cost report -> `cost-visibility`
- **FR-9** Approval bound to reviewed content -> `approval-binding`
- **FR-13** Dependency audit -> `supply-chain`
- **FR-14** MCP and image dependency review -> `supply-chain`
- **FR-15** Third-party notices -> `supply-chain`
- **FR-16** Stale statements -> `supply-chain`
- **NFR** Documentation per `CLAUDE.md` section 6 -> `guards-docs`
- **FR-17** Reliable start of an Orca worker -> `worker-launch`
- **FR-18** Hardening of the worker launch -> `worker-launch`

## Units

### Unit 1: tool-guards

**Description**: Gate what agents may do through tools: MCP write calls, and writes to check configuration.

**Assigned Requirements**: FR-1, FR-2, FR-3, FR-10

**Dependencies**: integration-suite-run

**Bolts**: tool-guards-mcp-policy-6d7e2dab, tool-guards-mcp-grant-6d7e2dab, tool-guards-config-protection-6d7e2dab

### Unit 2: integration-suite

**Description**: Run the project suite on the topic branch after each integration and before the MR.

**Assigned Requirements**: FR-4, FR-5, FR-19, FR-20

**Dependencies**: none

**Bolts**: integration-suite-run-6d7e2dab, integration-suite-hardening-6d7e2dab, integration-suite-discover-stability-6d7e2dab

### Unit 3: commit-scans

**Description**: Refuse secrets, invisible Unicode and personal paths in staged changes.

**Assigned Requirements**: FR-6, FR-11, FR-12

**Dependencies**: none

**Bolts**: commit-scans-secrets-6d7e2dab, commit-scans-content-6d7e2dab

### Unit 4: cost-visibility

**Description**: Make spending of a bolt visible without stopping it.

**Assigned Requirements**: FR-7, FR-8

**Dependencies**: none

**Bolts**: cost-visibility-reporting-6d7e2dab

### Unit 5: approval-binding

**Description**: Bind an approval to the content that was reviewed.

**Assigned Requirements**: FR-9

**Dependencies**: none

**Bolts**: approval-binding-digest-6d7e2dab

### Unit 6: supply-chain

**Description**: Keep third-party text, dependencies and images traceable, and correct stale statements.

**Assigned Requirements**: FR-13, FR-14, FR-15, FR-16

**Dependencies**: integration-suite-run

**Bolts**: supply-chain-notices-6d7e2dab, supply-chain-audit-6d7e2dab

### Unit 7: guards-docs

**Description**: Bilingual documentation of everything the intent changes.

**Assigned Requirements**: NFR

**Dependencies**: approval-binding-digest, commit-scans-content, commit-scans-secrets, cost-visibility-reporting, integration-suite-run, supply-chain-audit, supply-chain-notices, tool-guards-config-protection, tool-guards-mcp-grant, tool-guards-mcp-policy

**Bolts**: guards-docs-sync-6d7e2dab

### Unit 8: worker-launch

**Description**: `aidlc-run start` delivers a working Orca worker: ready agent, readable messages, installed dependencies.

**Assigned Requirements**: FR-17, FR-18

**Dependencies**: none

**Bolts**: worker-launch-fixes-6d7e2dab, worker-launch-hardening-6d7e2dab

### Unit: harness-followups

**Description**: Blocking closure of deferred suite and launch findings.

**Assigned Requirements**: FR-18, FR-19

**Dependencies**: integration-suite-discover-stability, integration-suite-hardening, worker-launch-hardening

**Bolts**: harness-followups-hardening-6d7e2dab

The harness-followups unit also includes harness-followups-boundary-fixes-6d7e2dab, blocking all remaining planned work until the three boundary/property findings are closed.
