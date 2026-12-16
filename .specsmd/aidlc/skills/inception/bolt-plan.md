# Skill: Plan Bolts

---

## Progress Display

Show at start of this skill:

```text
### Inception Progress
- [x] Intent created
- [x] Requirements gathered
- [ ] Generating artifacts...  ← current
    - [x] System Context
    - [x] Units
    - [x] Stories
    - [ ] Bolt Plan  ← this skill
- [ ] Artifacts reviewed (Checkpoint 3)
- [ ] Ready for Construction
```

---

## Checkpoints in This Skill

**NO INDIVIDUAL Checkpoint** - This skill is part of the batched artifact generation.

All artifacts (Context, Units, Stories, Bolts) are reviewed together at **Checkpoint 3** in the `review` skill.

---

## Goal

Group User Stories into logical Bolts (execution sessions) that will guide the Construction Phase.

---

## Input

- **Required**: Unit name
- **Required**: `unit-brief.md` for the unit (contains `default_bolt_type` if specified)
- **Required**: Stories for the unit (`stories/*.md`)
- **Required**: `.specsmd/aidlc/memory-bank.yaml` - artifact schema
- **Required**: `.specsmd/aidlc/templates/standards/catalog.yaml` - project type definitions

---

## Process

### 1. Analyze Stories

Review all stories to understand:

- Dependencies between stories
- Complexity and effort estimates
- Logical groupings by domain/feature

### 2. Determine Bolt Type

**Read bolt type from unit-brief.md or use default based on unit type.**

1. **Check unit-brief.md frontmatter** for `default_bolt_type`:

   ```yaml
   ---
   unit: expense-tracker-ui
   unit_type: frontend
   default_bolt_type: simple-construction-bolt
   ---
   ```

2. **If not specified**, use defaults based on unit type:
   - `unit_type: frontend` → `simple-construction-bolt`
   - `unit_type: cli` → `simple-construction-bolt`
   - `unit_type: backend` or unspecified → `ddd-construction-bolt`

3. **Bolt type templates** are located at:
   `.specsmd/aidlc/templates/construction/bolt-types/{bolt-type}.md`

**Available bolt types**:

- `ddd-construction-bolt` - For domain-heavy backend work (5 stages)
- `simple-construction-bolt` - For UI, integrations, utilities (3 stages)

### 3. Assess Story Complexity

For each story, evaluate these factors:

| Factor | Question | Low (1) | Medium (2) | High (3) |
|--------|----------|---------|------------|----------|
| **Complexity** | How intricate is the logic? | CRUD, known patterns | Business rules, validation | Novel algorithms, complex logic |
| **Uncertainty** | How clear are requirements? | Fully specified | Some ambiguity | Many unknowns (→ spike) |
| **Dependencies** | What external things does it need? | Self-contained | Internal APIs/units | External systems, 3rd party |
| **Testing** | What validation is needed? | Unit tests | Integration tests | E2E + manual validation |

### 4. Group Stories into Bolts

**Grouping rules:**

1. **Cohesion**: Stories for same domain concept → same bolt
2. **Dependencies**: Story A needs Story B → same or adjacent bolt
3. **Balance**: Mix high + low complexity stories
4. **Limit**: Max 5-6 stories per bolt
5. **Risk**: Any story with High (3) Uncertainty → spike bolt first

**Suggested groupings:**

- **Bolt 1**: Setup & Core Entities (foundational stories)
- **Bolt 2**: Primary Operations (main CRUD/business logic)
- **Bolt 3**: Integration & Edge Cases (advanced stories)

### 5. Analyze Dependencies

**CRITICAL**: Before defining sequence, analyze ALL dependencies:

#### 5a. Story Dependencies (within bolt)

For each story, check:

- Does it depend on another story's output?
- Does it require data/models from another story?

#### 5b. Bolt Dependencies (within unit)

For each bolt, determine:

- `requires_bolts`: Which bolts must complete first?
- `enables_bolts`: Which bolts are waiting on this one?
- `owned_paths`: Which paths (globs relative to the repository root) does the bolt change? Bolts that can run in the same wave must not own overlapping paths; if they do, add a dependency between them or narrow the paths

#### 5c. Unit Dependencies (cross-unit)

For each bolt, check if it depends on another unit:

- `requires_units`: Which units must be complete?
- Example: `api-bolt-1` may require `auth-service` unit to be complete

**Dependency Analysis Output**:

```markdown
## Dependency Analysis

### Within-Unit Dependencies

- **bolt-auth-2** requires bolt-auth-1 (Needs User entity)
- **bolt-auth-3** requires bolt-auth-2 (Needs Auth service)

### Cross-Unit Dependencies

- **bolt-api-1** requires auth-service unit (Needs auth tokens)
- **bolt-payment-1** requires user-service unit (Needs user data)

### Dependency Warnings
- ⚠️ bolt-api-1 blocked until auth-service unit complete
- ⚠️ Circular dependency detected: {if any}
```

### 6. Define Bolt Sequence

Establish execution order based on dependencies:

```markdown
## Bolt Sequence

```text

[Bolt 1] ──► [Bolt 2] ──► [Bolt 3]
   │            │
   ▼            ▼
 Entity      API Layer
 Setup       Implementation

```

## Cross-Unit Dependencies

```text

[auth-service] ──► [api-service]
                        │
                        ▼
                   [payment-service]

```

### 7. Create Bolt Instance Files (CRITICAL)

**⚠️ YOU MUST CREATE INDIVIDUAL BOLT DIRECTORIES WITH bolt.md FILES**
**⚠️ DO NOT CREATE A SUMMARY DOCUMENT CALLED "bolt-plan.md"**

1. **Read Path**: Check `schema.bolts` from `.specsmd/aidlc/memory-bank.yaml`
   *(Default: `memory-bank/bolts/{unit-slug}-{bolt-slug}-{intent-hash}/`)*

2. **Determine Bolt ID**:
   - Bolt IDs are symbolic: `{unit-slug}-{bolt-slug}-{intent-hash}` (e.g., `auth-service-foundation-87d7fac1`), kebab-case, no numeric prefix
   - `{intent-hash}` is the 8 lowercase hex hash of the intent id, created with `aidlc-git id new` when the intent is created
   - Generate the id of a new bolt: `aidlc-git id new --kind bolt --slug <bolt-slug> --unit <unit-slug> --intent <intent-id>`
   - `{bolt-slug}` names what the bolt delivers (e.g., `foundation`, `flows`, `hardening`)
   - Before creating an ID, check it: `aidlc-git id check --kind bolt --id <bolt-id> --intent <intent-id>`
   - Also check the `requires_bolts` and `enables_bolts` of the existing bolts for the id; the id must not appear there as another bolt
   - Execution order is expressed through bolt dependencies (`requires_bolts`, `enables_bolts`), not through numbering

   **⚠️ CRITICAL**: IDs must allow independent creation in different branches without collisions. Never derive an ID from a counter.

3. **Create Directory + File Per Bolt**:
   For EACH bolt in the plan:
   - Create directory: `memory-bank/bolts/{unit-slug}-{bolt-slug}-{intent-hash}/`
   - Create file inside: `memory-bank/bolts/{unit-slug}-{bolt-slug}-{intent-hash}/bolt.md`
   - Use template: `.specsmd/aidlc/templates/construction/bolt-template.md`

   **Naming Convention** (from `memory-bank.yaml`):
   - Format: `{unit-slug}-{bolt-slug}-{intent-hash}/` (symbolic, kebab-case, no numeric prefix)
   - The ID uniqueness is verified by the id check of step 2 (`aidlc-git id check --kind bolt --id <bolt-id> --intent <intent-id>`)
   - Examples: `auth-service-foundation-87d7fac1/`, `auth-service-flows-87d7fac1/`, `payment-service-checkout-87d7fac1/`

   **Example**: Planning bolts across multiple units (order from dependencies):

   ```text
   memory-bank/bolts/
   ├── auth-service-foundation-87d7fac1/bolt.md   ← requires_bolts: []
   ├── auth-service-flows-87d7fac1/bolt.md        ← requires_bolts: [auth-service-foundation-87d7fac1]
   ├── payment-service-checkout-87d7fac1/bolt.md  ← requires_bolts: [auth-service-foundation-87d7fac1]
   ├── auth-service-hardening-87d7fac1/bolt.md    ← requires_bolts: [auth-service-flows-87d7fac1]
   └── api-gateway-routing-87d7fac1/bolt.md       ← requires_bolts: [auth-service-hardening-87d7fac1]
   ```

   **Stage artifacts will be added to same directory during construction:**

   ```text
   memory-bank/bolts/auth-service-foundation-87d7fac1/
   ├── bolt.md                      ← You create this now
   └── {stage-artifacts}            ← Created during construction (varies by bolt type)
   ```

   *Note: Artifact names depend on bolt type (e.g., DDD bolts create `ddd-01-domain-model.md`, simple bolts create `implementation-plan.md`).*

4. **Bolt File Structure** (CRITICAL: Include all dependencies in frontmatter):

   ```markdown
   ---
   id: {unit-slug}-{bolt-slug}-{intent-hash}
   unit: {unit-slug}
   intent: {intent-slug}-{intent-hash}
   type: {bolt-type}  # From unit-brief.md or default (ddd-construction-bolt, simple-construction-bolt)
   status: planned
   stories: [story-1, story-2]
   created: {date}

   # Dependency Tracking (REQUIRED)
   requires_bolts: [auth-service-foundation-87d7fac1]       # Bolts that must complete first
   enables_bolts: [auth-service-hardening-87d7fac1, api-service-core-87d7fac1] # Bolts that depend on this
   owned_paths: [src/auth/**, tests/auth/**]                # Paths the bolt may change; no overlap between bolts of one wave
   requires_units: [auth-service]           # Units that must be complete
   blocks: false                            # true if waiting on dependency

   # Complexity Assessment (aggregate of included stories)
   complexity:
     avg_complexity: 2        # 1=Low, 2=Medium, 3=High
     avg_uncertainty: 1       # 1=Low, 2=Medium, 3=High
     max_dependencies: 2      # Highest dependency score among stories
     testing_scope: 2         # 1=Unit, 2=Integration, 3=E2E

   # Verifier selection (REQUIRED for a tdd-verified-construction-bolt, step 7.1)
   verification:
     roles: [security, functional, edge-case]  # roles selected by the developer
     roles_selected_by: {developer name}       # who selected them; never a coordinator, agent or worker
   ---

   ## Bolt: {unit-slug}-{bolt-slug}-{intent-hash}

   ### Objective
   {What this bolt will accomplish}

   ### Stories Included

   - [ ] **{story-id}**: {description} - Priority: {priority}

   ### Expected Outputs
   - {artifact 1}
   - {artifact 2}

   ### Dependencies

   #### Bolt Dependencies (within intent)

   - **auth-service-foundation-87d7fac1** (Required): Completed
   - **auth-service-flows-87d7fac1** (Optional): In Progress

   #### Unit Dependencies (cross-unit)

   - **auth-service**: Needs auth tokens - Completed

   #### Enables (other bolts waiting on this)
   - auth-service-hardening-87d7fac1
   - api-service-core-87d7fac1
   ```

#### 7.1 Select the verifier roles of every tdd-verified-construction-bolt

The verifier roles of a bolt are chosen by the developer, at every autonomy level including `autonomous`. The
coordinator, an agent and a worker never fill the keys: the answer is the developer's.

Ask one multi-select question per `tdd-verified-construction-bolt` of the plan, before `aidlc-gate init` and before
`aidlc-run start`:

- Offer every registered role: the built-ins `security`, `functional` and `edge-case`, plus the `id` of each entry in
  `verifiers` of `memory-bank/verification.yaml`.
- Mark the roles of `required_roles` (default `[security]`) as mandatory: the answer must contain them.
- Offer `default_roles` as the suggested selection, pre-selected and labelled as the suggestion; it is never applied on
  its own.
- Show the question and the answer at Checkpoint 3 in the `review` skill.

Record the answer in the frontmatter of the bolt, next to the keys of step 7:

```yaml
verification:
  roles: [security, functional, edge-case]   # roles selected by the developer
  roles_selected_by: <developer name>        # who answered; never a coordinator, agent or worker
```

A bolt of another type has no verifier roles; skip the question for it.

`aidlc-gate init` refuses a `tdd-verified-construction-bolt` whose `bolt.md` has no `verification.roles` or
`verification.roles_selected_by`, whose selection is empty, names an unregistered role or omits a role of
`required_roles`, and whose `roles_selected_by` is empty or a reserved non-human value (`coordinator`, `agent`,
`worker`, `auto`, `default`). There is no fallback to `default_roles`.

### 8. Assess the Complexity Level

The complexity level (`low`, `medium`, `high`) selects the model tier of every delegated stage of the bolt
(`memory-bank/model-selection.yaml`, `.specsmd/aidlc/model-catalog.yaml`). It is computed by a fixed rubric from the
`complexity` block of step 7 and the risk flags of the bolt.

1. **Set the risk flags** of each bolt from its stories:
   - `security`: the bolt changes authentication, authorization, secrets handling, input validation at a trust
     boundary or other security-sensitive code
   - `data-migration`: the bolt changes stored data or its schema in place
   - `public-interface`: the bolt changes a public API, a command line, a file format or another interface used
     outside the unit
2. **Compute the level** for each bolt created in step 7:

   ```text
   aidlc-models complexity --bolt <bolt-id> [--risk <flag>[,<flag>...]]
   ```

   The command writes `models.complexity` (`level`, `source: rubric`, `score`, `risk`, `rationale`) into the
   frontmatter of `bolt.md` and prints the level with its rationale. Omit `--risk` for a bolt without flags.
3. **Show the level** of every bolt in the summary of this skill (`level <level>` after the bolt type).
4. **On failure** (the command is missing or exits non-zero), show its message, leave `models.complexity` unset and
   continue: resolution then uses level `medium` with source `defaulted`.

The level is reviewed at Checkpoint 3 (`review` skill), where an override with a reason is offered.

### 9. Validate Plan

Check the plan against:

**Frontmatter Validation (CRITICAL - check each bolt.md)**:

- [ ] `id` - Bolt identifier present
- [ ] `unit` - Parent unit ID present
- [ ] `intent` - Parent intent ID present
- [ ] `type` - Bolt type specified (`ddd-construction-bolt` or `simple-construction-bolt`)
- [ ] `status` - Set to `planned`
- [ ] `stories` - **Array of story IDs included** (NOT just in body, MUST be in frontmatter)
- [ ] `created` - Timestamp present
- [ ] `requires_bolts` - Dependency array present (can be empty `[]`)
- [ ] `enables_bolts` - Enables array present (can be empty `[]`)
- [ ] `owned_paths` - Non-empty array of path globs for a bolt that changes files
- [ ] `complexity` - Complexity block with all 4 fields
- [ ] `models.complexity` - Level written by `aidlc-models complexity` (step 8), unless the command failed
- [ ] `verification.roles` - Roles selected by the developer for a `tdd-verified-construction-bolt` (step 7.1), all
  registered and holding every role of `required_roles`
- [ ] `verification.roles_selected_by` - Name of the developer who selected the roles; not a reserved value

**Content Validation**:

- [ ] All stories are assigned to bolts
- [ ] Dependencies are respected (bolt-to-bolt AND unit-to-unit)
- [ ] Each bolt has clear outputs
- [ ] No bolt is too large (max 5-6 stories)
- [ ] No circular dependencies exist
- [ ] Cross-unit dependencies are explicit
- [ ] A bolt that introduces an access restriction plans the tool-level enforcement point (the program that performs the action refuses it) in the same bolt; a text guard over command lines is not enough alone
- [ ] A `tdd-verified-construction-bolt` that changes files declares `verification.stub_files` in `bolt.md` before `aidlc-gate init` (the interfaces the tests compile against; an empty list when there are none)
- [ ] `aidlc-run plan --intent <intent-id>` reports no cycle and no `owned_paths` overlap between bolts that can run in the same wave

Run the check before the inception review:

```text
aidlc-run plan --intent <intent-id>
```

On a reported cycle or an `owned_paths` overlap, stop: re-plan the bolts (add a dependency or narrow `owned_paths`), then run the command again. Do not continue to the review until it reports neither.

### 10. Commit the Bolt Plan

Stage the artifacts with `git add memory-bank/intents/{intent-id}`, read `git diff --cached`, write the summary from the diff following `commit.style` and `commit.language` of `memory-bank/git.yaml`, then call:

```text
aidlc-git commit --intent <intent-id> --stage inception --summary "<summary>"
```

An intent without a `git:` block in `requirements.md` is not started: run `aidlc-git intent start --intent <intent-id>` first. A `git:` block of an older schema is refused by `aidlc-git` with the message `convert its git block to schema aidlc-git-state/v2`; it is converted once, outside the skill, before work continues. Commit nothing until the block is valid.

The stage commit covers the `bolt.md` of every bolt of the intent; no separate commit of `memory-bank/bolts` is needed.

---

## Output

### Directories & Files Created (REQUIRED)

**⚠️ YOU MUST CREATE THESE DIRECTORIES AND FILES:**

```text
memory-bank/bolts/{unit-slug}-{bolt-slug}-{intent-hash}/bolt.md  ← CREATE THIS DIRECTORY AND FILE
```

**Naming Convention** (from `memory-bank.yaml`):

- Format: `{unit-slug}-{bolt-slug}-{intent-hash}/` (symbolic, kebab-case, no numeric prefix)
- Example: `auth-service-foundation-87d7fac1/`, `auth-service-flows-87d7fac1/`, `analytics-tracker-events-87d7fac1/`

**⚠️ DO NOT CREATE:**

- `bolt-plan.md` (summary doc)
- `README.md` files
- Flat files like `auth-service-foundation.md` (must be in directory)
- Ordinal IDs with a numeric prefix or suffix (incorrect)

### Summary (displayed to user)

```markdown
## Bolt Plan Complete: {unit-name}

### Bolts Created

- [ ] **auth-service-foundation-87d7fac1** ({bolt-type}, level {level}): user-signup, user-login
- [ ] **auth-service-flows-87d7fac1** ({bolt-type}, level {level}): password-reset, email-verify
- [ ] **auth-service-hardening-87d7fac1** ({bolt-type}, level {level}): mfa-setup

For a `tdd-verified-construction-bolt` append `, verifier roles: {roles} - selected by {name}` to its line (step 7.1).

### Dependency Graph
auth-service-foundation-87d7fac1 ──► auth-service-flows-87d7fac1 ──► auth-service-hardening-87d7fac1

### Directories Created
✅ `memory-bank/bolts/auth-service-foundation-87d7fac1/bolt.md`
✅ `memory-bank/bolts/auth-service-flows-87d7fac1/bolt.md`
✅ `memory-bank/bolts/auth-service-hardening-87d7fac1/bolt.md`

### Total
- {n} bolts created
- {n} stories covered
```

**No menu** - Skill complete, return to agent.

---

## Test Contract

```yaml
input: Stories for unit
output: Bolt directories with bolt.md files
checkpoints: 0 (part of Checkpoint 3 batch)
```
