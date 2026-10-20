# Bolt Instance Template

## Mandatory Output Rules (READ FIRST)

- 🚫 **NEVER** use ASCII tables for options - they break at different terminal widths
- ✅ **ALWAYS** use numbered list format: `N - **Option**: Description`
- ✅ **ALWAYS** use status indicators: ✅ (done) ⏳ (current) [ ] (pending) 🚫 (blocked)

---

Use this template when creating new bolt instances during bolt planning.

**Directory Structure**: Each bolt gets its own directory containing the bolt metadata and stage artifacts:

```text
memory-bank/bolts/{bolt-id}/
├── bolt.md                      # Bolt instance metadata (this template)
├── ddd-01-domain-model.md       # Stage 1 artifact (created during execution)
├── ddd-02-technical-design.md   # Stage 2 artifact (created during execution)
└── ddd-03-test-report.md        # Stage 4 artifact (created during execution)
```

---

## Frontmatter

```yaml
---
id: {unit-slug}-{bolt-slug}-{intent-hash}
unit: {unit-slug}
intent: {intent-slug}-{intent-hash}
type: ddd-construction-bolt
status: planned
stories:
  - story-1
  - story-2
created: {YYYY-MM-DDTHH:MM:SSZ}
started: null
completed: null
current_stage: null
stages_completed: []

# Bolt Dependencies (for execution ordering)
requires_bolts: []          # Bolts that must complete before this bolt can start
enables_bolts: []           # Bolts that become unblocked when this bolt completes
owned_paths: []             # Path globs this bolt may change; bolts of one wave must not overlap
requires_units: []          # Units that must exist (usually empty)
blocks: false               # Computed: true if any requires_bolts are incomplete

# Complexity Assessment (aggregate of included stories)
complexity:
  avg_complexity: 2        # 1=Low, 2=Medium, 3=High
  avg_uncertainty: 1       # 1=Low, 2=Medium, 3=High
  max_dependencies: 2      # Highest dependency score among stories
  testing_scope: 2         # 1=Unit, 2=Integration, 3=E2E

# Model Selection (written by `aidlc-models complexity`; do not compute by hand)
models:
  complexity:
    level: medium            # low | medium | high; selects the tier of every delegated stage
    source: rubric           # rubric | override | defaulted
    score: 7                 # sum of the four complexity factors (4..12)
    risk: []                 # security, data-migration, public-interface
    rationale: "score 7 (2+1+2+2), no risk -> medium"
    override_reason: null    # set by `aidlc-models complexity --set <level> --reason <text>`
  pin: null                  # optional bolt pin: { tier | model, effort?, stages?: [<stage-key>] }
---
```

---

## Required Frontmatter Fields (VALIDATION CHECKLIST)

Before creating a bolt, verify ALL required fields are present:

| Field | Required | Description |
|-------|----------|-------------|
| `id` | **YES** | Bolt identifier (format: `{unit-slug}-{bolt-slug}-{intent-hash}`) |
| `unit` | **YES** | Parent unit ID |
| `intent` | **YES** | Parent intent ID |
| `type` | **YES** | Bolt type (`ddd-construction-bolt` or `simple-construction-bolt`) |
| `status` | **YES** | Current status (`planned`, `in-progress`, `complete`, `blocked`) |
| `stories` | **YES** | Array of story IDs included in this bolt |
| `created` | **YES** | Creation timestamp |
| `requires_bolts` | **YES** | Array of bolt IDs this depends on (can be empty `[]`) |
| `enables_bolts` | **YES** | Array of bolt IDs waiting on this (can be empty `[]`) |
| `owned_paths` | **YES** | Array of path globs the bolt may change (can be empty `[]` for a bolt without file changes) |
| `complexity` | **YES** | Complexity assessment block |
| `models` | No | Complexity level and optional pin; written by `aidlc-models complexity` at bolt planning. A missing block resolves as level `medium` (source `defaulted`) |

**If any required field is missing, the bolt is INVALID.**

The informal field `executor: <model>` of older bolts is a legacy pin: a bolt without `models.pin` that still carries
it resolves as if pinned to that model, and `aidlc-models doctor` warns about it. New bolts use `models.pin`.
The frozen model assignment of a started bolt is stored in `memory-bank/bolts/{bolt-id}/models/assignment.json`
(written by `aidlc-models freeze` in `bolt-start`), its run records in `memory-bank/bolts/{bolt-id}/model-runs.jsonl`.

---

## Content

```markdown
# Bolt: {bolt-id}

## Overview

{Brief description of what this bolt will accomplish}

## Objective

{Specific goal of this bolt tied to the stories it covers}

## Stories Included

- **{story-1}**: {title} (Must)
- **{story-2}**: {title} (Should)

## Bolt Type

**Type**: {type name}
**Definition**: `.specsmd/aidlc/templates/construction/bolt-types/{type}.md`

## Stages

- [ ] **1. {stage-1}**: Pending → {artifact}
- [ ] **2. {stage-2}**: Pending → {artifact}
- [ ] **3. {stage-3}**: Pending → {artifact}
- [ ] **4. {stage-4}**: Pending → {artifact}

## Dependencies

### Requires
- {Previous bolt or None}

### Enables
- {Next bolt or deployment}

## Success Criteria

- [ ] All stories implemented
- [ ] All acceptance criteria met
- [ ] Tests passing
- [ ] Code reviewed

## Notes

{Any additional context or considerations}
```

---

## Status Values

- **planned**: Bolt created, not started
- **in-progress**: Currently being executed
- **complete**: All stages done
- **blocked**: Cannot proceed due to dependency

---

## Stage Status Symbols

- [ ] = Pending
- ⏳ = In Progress
- ✅ = Complete
- 🚫 = Blocked

---

## Example

```yaml
---
id: auth-service-foundation-87d7fac1
unit: auth-service
intent: user-authentication-87d7fac1
type: ddd-construction-bolt
status: in-progress
stories:
  - story-1
  - story-2
created: 2024-12-05
started: 2024-12-05
completed: null
current_stage: design
stages_completed:
  - name: model
    completed: 2024-12-05T10:00:00Z
    artifact: ddd-01-domain-model.md

requires_bolts: []
enables_bolts:
  - auth-service-flows-87d7fac1
requires_units: []
blocks: false

complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 2
---

# Bolt: auth-service-foundation-87d7fac1

## Overview

First bolt for authentication service covering user registration and login.

## Objective

Implement core authentication functionality including user registration with email verification and secure login.

## Stories Included

- **story-1**: User can register (Must)
- **story-2**: User can login (Must)

## Bolt Type

**Type**: DDD Construction Bolt
**Definition**: `.specsmd/aidlc/templates/construction/bolt-types/ddd-construction-bolt.md`

## Stages

- ✅ **1. model**: Complete → ddd-01-domain-model.md
- ⏳ **2. design**: In Progress → ddd-02-technical-design.md ← current
- [ ] **3. implement**: Pending → src/auth-service/
- [ ] **4. test**: Pending → ddd-03-test-report.md

## Dependencies

### Requires
- None (first bolt)

### Enables
- auth-service-flows-87d7fac1 (MFA implementation)

## Success Criteria

- ✅ Domain model defined
- [ ] API design complete
- [ ] Implementation complete
- [ ] Tests passing
```
