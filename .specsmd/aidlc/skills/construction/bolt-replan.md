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

- ✅ **auth-service-foundation** ({bolt-type}): user-signup, user-login - completed - No dependencies
- ⏳ **auth-service-flows** ({bolt-type}): password-reset, email-verify - in-progress - requires auth-service-foundation
- [ ] **auth-service-hardening** ({bolt-type}): mfa-setup - planned - requires auth-service-flows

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
   - Check that the ID is not used in `memory-bank/`, in any branch (`git branch -a`) or in `dev` (`git ls-tree -r --name-only dev memory-bank/bolts/`)
   - Execution order is expressed through `requires_bolts`, not through numbering

3. **Create new bolt(s)**:
   - Use template: `.specsmd/aidlc/templates/construction/bolt-template.md`
   - All bolts use type `ddd-construction-bolt` (see: `.specsmd/aidlc/templates/construction/bolt-types/ddd-construction-bolt.md`)
   - Set `requires_bolts` based on dependencies
   - Include complexity assessment (aggregate of included stories)
   - Update `enables_bolts` on existing bolts if needed

4. **Output**:

   ```markdown
   ## Bolts Appended

   Created 1 new bolt:

   - [ ] **auth-service-extensions** ({bolt-type}): session-mgmt, api-keys - requires auth-service-hardening

   Updated dependency graph:
   auth-service-foundation → auth-service-flows → auth-service-hardening → auth-service-extensions (NEW)

   File created: `memory-bank/bolts/auth-service-extensions/bolt.md`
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

   - ⏳ **auth-service-flows** ({bolt-type}): password-reset, email-verify, mfa-setup - in-progress - ⚠️ Confirm to split
   - [ ] **auth-service-hardening** ({bolt-type}): session-mgmt, api-keys, rate-limit - planned - ✅ Can split

   Enter bolt ID to split:
   ```

2. **Propose split**:

   ```markdown
   ## Split Proposal: auth-service-hardening

   Current: 3 stories (session-mgmt, api-keys, rate-limit)

   Proposed split:

   - **auth-service-hardening**: session-mgmt - Core feature
   - **auth-service-extensions**: api-keys, rate-limit - Related edge cases

   Accept this split? (yes/no/customize)
   ```

3. **Execute split**:
   - Archive or update original bolt file
   - Create new bolt files with new symbolic IDs (checked as in Append step 2)
   - Update dependencies on dependent bolts
   - Update `enables_bolts` on prerequisite bolts

4. **Output**:

   ```markdown
   ## Bolt Split Complete

   Original: auth-service-hardening (updated)

   Created:

   - [ ] **auth-service-hardening** ({bolt-type}): session-mgmt - requires auth-service-flows
   - [ ] **auth-service-extensions** ({bolt-type}): api-keys, rate-limit - requires auth-service-hardening

   Updated files:
   - `memory-bank/bolts/auth-service-hardening/bolt.md` (updated)
   - `memory-bank/bolts/auth-service-extensions/bolt.md` (created)
   - `memory-bank/bolts/auth-service-flows/bolt.md` (updated enables_bolts)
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

   auth-service-foundation (completed) → auth-service-flows (in-progress) → auth-service-hardening (planned) → auth-service-extensions (planned)

   - 1 - **auth-service-foundation**: completed - ❌ Cannot move
   - 2 - **auth-service-flows**: in-progress - ⚠️ Will pause if moved
   - 3 - **auth-service-hardening**: planned - ✅ Can move
   - 4 - **auth-service-extensions**: planned - ✅ Can move
   ```

2. **Get new order**:

   ```markdown
   Enter new order for planned bolts (comma-separated IDs):
   Example: auth-service-extensions, auth-service-hardening

   This will execute auth-service-extensions before auth-service-hardening.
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

   auth-service-foundation (completed) → auth-service-flows (in-progress) → auth-service-extensions (planned) → auth-service-hardening (planned)

   Updated files:
   - `memory-bank/bolts/auth-service-hardening/bolt.md` (requires_bolts updated)
   - `memory-bank/bolts/auth-service-extensions/bolt.md` (requires_bolts updated)
   ```

---

## Dependency Management

When modifying bolts, always update dependencies:

### Frontmatter Fields

```yaml
---
id: auth-service-hardening
type: ddd-construction-bolt
requires_bolts: [auth-service-flows]
enables_bolts: [auth-service-extensions]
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

After splitting auth-service-flows:

```markdown
## Replanning History

- **2025-12-07**: split - auth-service-flows → auth-service-flows, auth-service-hardening - Scope too large - ✅ Approved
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
