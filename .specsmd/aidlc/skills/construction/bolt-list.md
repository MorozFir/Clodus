# Skill: List Bolts

---

## Checkpoints in This Skill

| Checkpoint | Purpose | Wait For |
|------------|---------|----------|
| Checkpoint 1 | Which bolt to work on? | User selection |

---

## Goal

Display all bolt instances with their status, optionally filtered by unit or intent.

---

## Input

- **Required**: `.specsmd/aidlc/memory-bank.yaml` - artifact schema
- **Optional**: `--unit` - filter by unit name
- **Optional**: `--intent` - filter by intent name

---

## Process

### 1. Load Schema

Read `.specsmd/aidlc/memory-bank.yaml` to get the `bolts` path.
*(Default: `memory-bank/bolts/`)*

### 2. Scan Bolt Files

For each bolt directory in `memory-bank/bolts/`:

1. Read `bolt.md` frontmatter for metadata
2. Extract: id, unit, intent, bolt_type, status, current_stage, stories
3. The `bolt_type` field indicates which bolt type definition to use for stage information

### 3. Apply Filters

If `--unit` or `--intent` provided:

- Filter bolts to match the specified criteria
- Show "No bolts found" if none match

### 4. Calculate Progress

For each bolt, determine progress:

- **planned**: 0% - Not started
- **in-progress**: `stages_completed / total_stages`
- **complete**: 100%
- **blocked**: Show blocker reason

### 5. Display Results

Sort bolts by:

1. In-progress first (active work)
2. Planned (upcoming)
3. Blocked (needs attention)
4. Completed (historical)

---

## Output

```markdown
## Bolts Overview

### Active Bolts

- ⏳ **auth-service-flows** (auth-service, {bolt-type}) - Stage: {current-stage}, 2/4 (50%) ← working

### Planned Bolts

- [ ] **auth-service-hardening** (auth-service) - Stories: mfa-setup, session-mgmt - Ready ✅
- [ ] **payment-api-charges** (payment-api) - Stories: create-charge, refund-charge, list-charges - Ready ✅

### Blocked Bolts

- 🚫 **api-gateway-routing** - Waiting for auth (since 2024-12-04)

### Completed Bolts

- ✅ **auth-service-foundation** (auth-service) - Completed 2024-12-05 (4 hours)

### Summary
- **Total**: {n} bolts
- **In Progress**: {n}
- **Planned**: {n}
- **Completed**: {n}
- **Blocked**: {n}

### Actions

1 - **Continue active bolt**: Resume `auth-service-flows`
2 - **Start planned bolt**: Begin `auth-service-hardening`
3 - **View bolt status**: Check detailed status
4 - **Plan new bolts**: Create additional bolts

**Type a number or bolt ID to continue.**
```

---

## Output (Filtered)

```markdown
## Bolts for Unit: {unit-name}

- ✅ **{unit-name}-{bolt-slug-a}-{intent-hash}** ({bolt-type}) - Completed 100% - Stories: {story-slug-1}, {story-slug-2}
- ⏳ **{unit-name}-{bolt-slug-b}-{intent-hash}** ({bolt-type}) - In progress 50% - Stories: {story-slug-3}, {story-slug-4} ← current
- [ ] **{unit-name}-{bolt-slug-c}-{intent-hash}** ({bolt-type}) - Planned 0% - Stories: {story-slug-5}

### Quick Actions

1 - **Continue {unit-name}-{bolt-slug-b}-{intent-hash}**: Resume current work
2 - **View {unit-name}-{bolt-slug-a}-{intent-hash} status**: Review completed bolt

**Type a number to continue.**
```

---

## Bolt Selection

**Checkpoint 1**: Ask user which bolt to work on:

```text
### Available Bolts

1 - {unit-name}-{bolt-slug-a}-{intent-hash} (planned) - Stories: {story-slug-1}, {story-slug-2}
2 - {unit-name}-{bolt-slug-b}-{intent-hash} (planned) - Stories: {story-slug-3}, {story-slug-4}

Which bolt would you like to work on?
```

**Wait for user response.**

**CRITICAL**: This skill never auto-selects a bolt; it always asks which bolt. The coordinator loop of the construction
agent (`--intent`) does not use this skill: there `aidlc-run next` selects the bolts.

---

## Transition

After user selects bolt at Checkpoint 1:

- → **Bolt Start** - execute selected bolt

---

## Test Contract

```yaml
input: Unit name or intent filter
output: List of bolts with status
checkpoints: 1
  - Checkpoint 1: User selects which bolt to work on
```
