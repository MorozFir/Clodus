# Skill: Replan Bolts (Construction Context)

---

## Role

Utility skill to modify bolt plans during Construction - add, split, or reorder bolts.

**NO Checkpoint** - Replanning is a utility operation. Changes are validated through normal bolt execution checkpoints.

---

## Goal

Replan bolts during Construction phase - add new bolts, split existing ones, or reorder based on learnings during execution.

---

## Input

- **Required**: `--unit` - The unit to replan bolts for
- **Required**: `.specsmd/aidlc/memory-bank.yaml` - artifact schema
- **Optional**: `--action` - One of: `status`, `append`, `split`, `reorder`

---

## Process

### 1. Read Existing Bolts

**CRITICAL**: Always start by reading all existing bolts for the unit.

```markdown
## Current Bolt Status: {unit-name}

- ✅ **auth-service-foundation-87d7fac1** ({bolt-type}): user-signup, user-login - completed - No dependencies
- ⏳ **auth-service-flows-87d7fac1** ({bolt-type}): password-reset, email-verify - in-progress - requires auth-service-foundation-87d7fac1
- [ ] **auth-service-hardening-87d7fac1** ({bolt-type}): mfa-setup - planned - requires auth-service-flows-87d7fac1

### Summary

- **Completed**: 1
- **In Progress**: 1
- **Planned**: 1
- **Total Stories Covered**: 5
```

### 2. Determine Action

Ask user what they want to do:

```markdown
## Replanning Options

What would you like to do?

1. **View Status** - See current bolt plan and progress
2. **Append Bolts** - Add new bolts for uncovered stories or new work
3. **Split Bolt** - Break a large planned bolt into smaller ones
4. **Reorder** - Change execution order or adjust dependencies

Select an option (1-4):
```

---

## Action: Append New Bolts

### When to Use

- New stories added during construction
- Discovered work not covered by existing bolts
- Need additional bolts for edge cases

### Process

1. **Check uncovered stories**:

   ```markdown
   ## Uncovered Stories

   Stories not assigned to any bolt:

   - [ ] **session-mgmt**: Session management - Should
   - [ ] **api-keys**: API key generation - Could
   ```

2. **Determine next bolt ID**:
   - Choose a symbolic ID `{unit-slug}-{bolt-slug}-{intent-hash}` (e.g., `auth-service-extensions-87d7fac1`), kebab-case, no numeric prefix
   - Generate the ID: `aidlc-git id new --kind bolt --slug <bolt-slug> --unit <unit-slug> --intent <intent-id>`
   - Check that the ID is free in `memory-bank/`, in branches and in worktrees: `aidlc-git id check --kind bolt --id <bolt-id> --intent <intent-id>`
   - Execution order is expressed through `requires_bolts`, not through numbering

3. **Create new bolt(s)**:
   - Use template: `.specsmd/aidlc/templates/construction/bolt-template.md`
   - All bolts use type `ddd-construction-bolt` (see: `.specsmd/aidlc/templates/construction/bolt-types/ddd-construction-bolt.md`)
   - Set `requires_bolts` based on dependencies
   - Include complexity assessment (aggregate of included stories)
   - Assess the complexity level as in step 8 of `.specsmd/aidlc/skills/inception/bolt-plan.md`: set the risk flags
     and run `aidlc-models complexity --bolt <bolt-id> [--risk <flags>]`
   - Update `enables_bolts` on existing bolts if needed

4. **Output**:

   ```markdown
   ## Bolts Appended

   Created 1 new bolt:

   - [ ] **auth-service-extensions-87d7fac1** ({bolt-type}): session-mgmt, api-keys - requires auth-service-hardening-87d7fac1

   Updated dependency graph:
   auth-service-foundation-87d7fac1 → auth-service-flows-87d7fac1 → auth-service-hardening-87d7fac1 → auth-service-extensions-87d7fac1 (NEW)

   File created: `memory-bank/bolts/auth-service-extensions-87d7fac1/bolt.md`
   ```

---

## Action: Split Bolt

### When to Use

- Bolt is taking too long
- Bolt scope creep discovered
- Need to parallelize work

### Rules

- 🛑 **Cannot split completed bolts**
- ⚠️ **Splitting in-progress bolt requires confirmation** (will mark current as completed at current stage)
- ✅ **Can freely split planned bolts**

### Process

1. **Select bolt to split**:

   ```markdown
   ## Select Bolt to Split

   Splittable bolts (planned or in-progress):

   - ⏳ **auth-service-flows-87d7fac1** ({bolt-type}): password-reset, email-verify, mfa-setup - in-progress - ⚠️ Confirm to split
   - [ ] **auth-service-hardening-87d7fac1** ({bolt-type}): session-mgmt, api-keys, rate-limit - planned - ✅ Can split

   Enter bolt ID to split:
   ```

2. **Propose split**:

   ```markdown
   ## Split Proposal: auth-service-hardening-87d7fac1

   Current: 3 stories (session-mgmt, api-keys, rate-limit)

   Proposed split:

   - **auth-service-hardening-87d7fac1**: session-mgmt - Core feature
   - **auth-service-extensions-87d7fac1**: api-keys, rate-limit - Related edge cases

   Accept this split? (yes/no/customize)
   ```

3. **Execute split**:
   - Archive or update original bolt file
   - Create new bolt files with new symbolic IDs: generate each ID, then check it
     - `aidlc-git id new --kind bolt --slug <bolt-slug> --unit <unit-slug> --intent <intent-id>`
     - `aidlc-git id check --kind bolt --id <bolt-id> --intent <intent-id>`
   - Bolt branch of the original bolt: when its `bolt.md` has a `git:` block with `branch` (recorded by `aidlc-git bolt start`), keep that branch and its worktree unchanged until the bolt is integrated (`aidlc-git integrate --intent <intent-id> --bolt <bolt-id> --summary "<summary>"`) or abandoned. Abandon a bolt branch only after explicit confirmation from the human, and never delete or rename the branch in this skill. New bolts get their own branches with `aidlc-git bolt start <bolt-id>` when they start. The same rule applies when a bolt is renamed: the old id keeps its branch, and the renamed bolt is a new bolt with a new id
   - Update the `complexity` block of the original bolt and give the new bolts their own block, then assess the
     complexity level of every changed or new planned bolt as in step 8 of
     `.specsmd/aidlc/skills/inception/bolt-plan.md` (`aidlc-models complexity --bolt <bolt-id> [--risk <flags>]`); a
     started bolt keeps its frozen model assignment
   - Update dependencies on dependent bolts
   - Update `enables_bolts` on prerequisite bolts

4. **Output**:

   ```markdown
   ## Bolt Split Complete

   Original: auth-service-hardening-87d7fac1 (updated)

   Created:

   - [ ] **auth-service-hardening-87d7fac1** ({bolt-type}): session-mgmt - requires auth-service-flows-87d7fac1
   - [ ] **auth-service-extensions-87d7fac1** ({bolt-type}): api-keys, rate-limit - requires auth-service-hardening-87d7fac1

   Updated files:
   - `memory-bank/bolts/auth-service-hardening-87d7fac1/bolt.md` (updated)
   - `memory-bank/bolts/auth-service-extensions-87d7fac1/bolt.md` (created)
   - `memory-bank/bolts/auth-service-flows-87d7fac1/bolt.md` (updated enables_bolts)
   ```

---

## Action: Reorder Bolts

### When to Use

- Dependencies changed during construction
- Need to prioritize different bolt
- Discovered blocking dependency

### Rules

- 🛑 **Cannot reorder completed bolts**
- 🛑 **Cannot move bolt before its dependencies**
- ⚠️ **Reordering in-progress bolt pauses it**

### Process

1. **Show current order**:

   ```markdown
   ## Current Execution Order

   auth-service-foundation-87d7fac1 (completed) → auth-service-flows-87d7fac1 (in-progress) → auth-service-hardening-87d7fac1 (planned) → auth-service-extensions-87d7fac1 (planned)

   - 1 - **auth-service-foundation-87d7fac1**: completed - ❌ Cannot move
   - 2 - **auth-service-flows-87d7fac1**: in-progress - ⚠️ Will pause if moved
   - 3 - **auth-service-hardening-87d7fac1**: planned - ✅ Can move
   - 4 - **auth-service-extensions-87d7fac1**: planned - ✅ Can move
   ```

2. **Get new order**:

   ```markdown
   Enter new order for planned bolts (comma-separated IDs):
   Example: auth-service-extensions-87d7fac1, auth-service-hardening-87d7fac1

   This will execute auth-service-extensions-87d7fac1 before auth-service-hardening-87d7fac1.
   ```

3. **Validate dependencies**:
   - Check if new order violates any `requires_bolts`
   - Warn if dependency issue found

4. **Execute reorder**:
   - Update `requires_bolts` and `enables_bolts` in affected bolt files
   - Recalculate execution sequence

5. **Output**:

   ```markdown
   ## Reorder Complete

   New execution order:

   auth-service-foundation-87d7fac1 (completed) → auth-service-flows-87d7fac1 (in-progress) → auth-service-extensions-87d7fac1 (planned) → auth-service-hardening-87d7fac1 (planned)

   Updated files:
   - `memory-bank/bolts/auth-service-hardening-87d7fac1/bolt.md` (requires_bolts updated)
   - `memory-bank/bolts/auth-service-extensions-87d7fac1/bolt.md` (requires_bolts updated)
   ```

---

## Dependency Management

When modifying bolts, always update dependencies:

### Frontmatter Fields

```yaml
---
id: auth-service-hardening-87d7fac1
type: ddd-construction-bolt
requires_bolts: [auth-service-flows-87d7fac1]
enables_bolts: [auth-service-extensions-87d7fac1]
requires_units: []
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 2
  testing_scope: 2
---
```

Note: Do NOT use comments inside YAML frontmatter. Keep it clean.

See full template: `.specsmd/aidlc/templates/construction/bolt-template.md`

### Validation Rules

1. **No circular dependencies**: A → B → C → A is invalid
2. **No orphaned bolts**: Every bolt (except first) must have `requires_bolts`
3. **Consistent enables/requires**: If A enables B, then B requires A

---

## Human Validation Point

> "I've analyzed the current bolt plan for `{unit-name}`. There are {n} bolts: {completed} completed, {in_progress} in progress, {planned} planned. What would you like to do? (1) View status, (2) Append bolts, (3) Split a bolt, (4) Reorder bolts"

---

## Construction Log

**IMPORTANT**: After ANY replanning action, update the construction log.

### Location

`{unit-path}/construction-log.md`

### On First Replan

If construction log doesn't exist, create it using template:
`.specsmd/aidlc/templates/construction/construction-log-template.md`

Initialize with:

- Original bolt plan from inception
- First replanning entry

### On Every Replan

Add entry to Replanning History:

```markdown
| {today} | {action} | {change description} | {reason} | Yes |
```

Update Current Bolt Structure to reflect changes.

### Example

After splitting auth-service-flows-87d7fac1:

```markdown
## Replanning History

- **2025-12-07**: split - auth-service-flows-87d7fac1 → auth-service-flows-87d7fac1, auth-service-hardening-87d7fac1 - Scope too large - ✅ Approved
```

---

## Transition

After replanning:

- → **Bolt Start** (`.specsmd/skills/construction/bolt-start.md`) - continue execution
- → **Bolt Status** (`.specsmd/skills/construction/bolt-status.md`) - verify changes
- → **Inception Agent** - if major scope change requires new stories

---

## Test Contract

```yaml
input: Unit name, action (status|append|split|reorder)
output: Updated bolt plan with dependency graph
checkpoints: 0 (utility operation)
```
