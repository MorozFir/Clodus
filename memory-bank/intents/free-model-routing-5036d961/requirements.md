---
git:
  schema: aidlc-git-state/v2
  topic_branch: feature/ecc-adoption
  target_branch: dev
  topic_worktree: /home/morozfir/orca/workspaces/Clodus/dev
intent: free-model-routing-5036d961
phase: inception
status: inception-complete
created: 2026-12-15T00:00:00Z
updated: 2026-12-15T08:27:20Z
autonomy: autonomous
---

# Requirements: Free Model Routing

## Intent Overview

Extend model selection (`aidlc-models`, intent `model-selection`) with a client `opencode`. Delegated stages that are
classified as simplest run on the free models `opencode/*-free` through `opencode run`. When the free models are
unavailable or their limit is exhausted, the stage is re-run on the main client and `opencode` is skipped for a
cooldown period.

Type: Enhancement. Scope: delegated stages of AI-DLC (bolt stages, workers, inception/verify roles resolved by
`aidlc-models resolve`). Out of scope: routing of requests inside an interactive session, an own proxy, quota
accounting of the provider.

## Business Goals

| Goal | Success Metric | Priority |
|------|----------------|----------|
| Reduce main-client usage on simple stages | Stages matching the rule run on `opencode` while it is available | Must |
| No loss of work at limit exhaustion | Every stage that failed with a limit error completes on the main client without manual action | Must |
| Keep quality gates on the main client | Excluded stages never resolve to `opencode` | Must |

---

## Functional Requirements

### FR-1: Client profile `opencode`
- **Description**: `aidlc-models` knows the client `opencode`: catalogue descriptor (executor kind, launch and probe
  commands based on `opencode run -m <model>` and `opencode models`), tier `free` listing the discovered
  `opencode/*-free` models. Discovery lists models with `opencode models` and keeps only ids ending in `-free`.
- **Acceptance Criteria**: `aidlc-models discover --client opencode` writes the tier `free` without non-free ids;
  `aidlc-models resolve` accepts the client; schema validation passes for a config with and without `opencode`.
- **Priority**: Must

### FR-2: Routing rule
- **Description**: A stage is routed to `opencode` only when (a) the bolt complexity is `low` and (b) the stage key is
  listed in `free_routing.stages` of `memory-bank/model-selection.yaml`, and (c) the stage is launched through the Orca
  executor (`opencode` has no native subagent executor). Default list: `construction.worker` (for bolt types other
  than `tdd-verified-construction-bolt`), `construction.spike.document`, `construction.tdd.report`. Any other stage
  resolves as before.
- **Acceptance Criteria**: table-driven test over complexity x stage; stage outside the list or complexity above `low`
  never resolves to `opencode`; routing is off when `free_routing.enabled` is not `true` (default `false`).
- **Priority**: Must

### FR-3: Excluded stages
- **Description**: Stages `verify.security-verifier` and every stage with `constraints.min_tier` of `deep` are never
  routed to `opencode`; this exclusion wins over the stage list. Test authoring and implementation stages of
  `tdd-verified-construction-bolt` are excluded by default.
- **Acceptance Criteria**: adding an excluded stage to `free_routing.stages` is rejected by config validation with a
  message naming the stage.
- **Priority**: Must

### FR-4: Fallback on limit error
- **Description**: When the `opencode` run ends with a limit or availability error (HTTP 429, quota or rate-limit
  message, model not available, provider unreachable), the same stage is re-run once on the main client resolved by the
  ordinary rule. The failed attempt is recorded in the run records with the reason class.
- **Acceptance Criteria**: simulated limit error leads to exactly one re-run on the main client; a non-limit error
  (stage failure, test failure) is not re-run on the main client; the stage result carries both attempts.
- **Priority**: Must

### FR-5: Cooldown state
- **Description**: After a limit error `opencode` is skipped for `free_routing.cooldown_minutes` (default 60). State is
  a local git-ignored file `memory-bank/model-selection.state.yaml` with `opencode.blocked_until` (UTC). Resolution
  during cooldown behaves as if `free_routing.enabled` were `false`; after the time passes the next stage tries
  `opencode` again. A successful run clears the state.
- **Acceptance Criteria**: during cooldown `aidlc-models resolve` returns the main client; after expiry it returns
  `opencode` again; a corrupt or missing state file is treated as no cooldown and does not fail resolution.
- **Priority**: Must

### FR-6: Visibility
- **Description**: `aidlc-models resolve --json` reports the routing decision (`routed`, `reason`, `blocked_until`);
  run records and the usage report show stages per client with counts of free runs and fallbacks.
- **Acceptance Criteria**: report lists `opencode` runs and fallbacks separately; resolve output names the reason for
  not routing (disabled, complexity, stage not listed, excluded, cooldown).
- **Priority**: Should

### FR-7: Documentation
- **Description**: Bilingual documentation (`docs/en/model-selection/`, `docs/ru/model-selection/`) of configuration
  keys, routing rule, fallback, cooldown and data-handling note.
- **Acceptance Criteria**: both trees contain identical sections; configuration example validates against the schema.
- **Priority**: Must

### FR-8: Verifier registry and selection
- **Description**: Verifier roles of `tdd-verified-construction-bolt` come from a registry `verifiers` in
  `memory-bank/verification.yaml` instead of a fixed list. Built-in entries `security`, `functional`, `edge-case`;
  custom entries carry `id`, agent definition name, model stage key `verify.<id>` and a description. A bolt selects
  roles with `verification.roles` in `bolt.md`; without it `default_roles` applies (default: all three built-ins).
  `required_roles` (default `[security]`) cannot be deselected. The gate, ledger, findings/loop-state schemas, hook role
  rules, model catalogue and run capture accept every registered role id.
- **Acceptance Criteria**: a bolt with `roles: [security, functional]` runs exactly two verifiers and the round
  completes without an `edge-case` report; deselecting a required role, an unknown role or an empty list is refused at
  `aidlc-gate init` with a message naming the role; a config without `verifiers` behaves exactly as today; a custom
  role's findings pass schema validation and appear in the ledger.
- **Priority**: Must

### FR-9: Skill to create a verifier
- **Description**: Skill `aidlc-verifier-create` creates a custom verifier: asks id, focus, evidence bar and model
  tier; writes `.claude/agents/aidlc-<id>-verifier.md` following `aidlc-verifier-protocol` and `aidlc-findings-format`
  (read-only tools plus `Write` of its single output path), adds the registry entry and the model stage, then runs
  `aidlc-gate verifier check --id <id>`.
- **Acceptance Criteria**: a new verifier created by the skill passes `aidlc-gate verifier check` and can be selected
  by a bolt; ids colliding with built-in or existing roles or not kebab-case are refused; documentation in
  `docs/en/verification/` and `docs/ru/verification/` describes the registry, selection and the skill.
- **Priority**: Must

---

## Non-Functional Requirements

### Security and data handling
| Requirement | Metric | Target |
|-------------|--------|--------|
| No secrets to free models | Prompts of routed stages pass the existing outbound secret scan | 0 bypasses |
| Provider logging notice | Documentation states that free models may log requests | present in en and ru |
| Subprocess safety | `opencode` is started with an argument array, never through a shell | 100% of call sites |

### Reliability
| Requirement | Metric | Target |
|-------------|--------|--------|
| Fallback latency | Time from limit error to start of the main-client run | < 5 s excluding queueing |
| Bounded retries | Re-runs per stage | exactly 1, no loop between clients |
| State robustness | Concurrent bolts writing the state file | atomic write, no corruption |

### Compatibility
| Requirement | Metric | Target |
|-------------|--------|--------|
| Default behaviour | Config without `free_routing` | identical resolution to the current release |
| Missing binary | `opencode` not installed | routing off, no error |

---

## Constraints

- Extends `integrations/specsmd` (TypeScript workspace); bilingual comments; exit codes from `src/shared/exit-codes.ts`.
- Reuses the model-selection schema validator, run records and report modules; no new runtime dependency.
- Open items to settle in design: how `opencode` stages are launched under Orca workers (executor kind) and how a
  limit error is detected reliably from `opencode run` exit status and output.

## Success Criteria

- With `free_routing.enabled: true`, a low-complexity listed stage runs on an `opencode/*-free` model and a simulated
  limit error produces one successful main-client re-run and a cooldown entry.
