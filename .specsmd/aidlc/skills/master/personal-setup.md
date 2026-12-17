# Skill: Personal Setup

---

## Role

Setup skill that stores the preferences of one developer: language, available models and personal settings keys. It
runs on the first activation in a clone of an initialized project and after `project-init` in a new project.

**NO Checkpoint** - every answer is confirmed inline.

---

## Goal

Create or update the personal files of the developer without touching anything the team owns.

---

## Input

- `CLAUDE.local.md` (optional, git-ignored)
- `memory-bank/*.local.yaml` (optional, git-ignored)
- `memory-bank/model-selection.yaml` (optional, defines the clients and tiers of the project)
- The key classification table of `integrations/specsmd/src/shared/settings-overlay.ts` (source of the allowed keys)

---

## Write rules (CRITICAL)

- Write only `CLAUDE.local.md` and `memory-bank/<name>.local.yaml` files. Never write a committed file.
- Never stage or commit a personal file. When `git status` lists one as untracked, report that it is missing from
  `.gitignore` (the project ignores `CLAUDE.local.md` and `memory-bank/*.local.yaml`), stop writing and do not
  stage it.
- Write only keys classified `personal` or `both` in the key classification table. A `project` key in a personal
  file is refused by the settings loader.
- The autonomy level (`default_level` of `memory-bank/autonomy.yaml`) is a `project` key: never ask for it and never
  write it to a personal file. It is changed only by the developer with `aidlc-run autonomy set`; when the developer
  asks for it, show that command and do not run it.
- Change only the keys the developer answered. A key the developer did not answer keeps its value; a key that is not
  in the file stays absent.

---

## Process

### 1. Show current values

Read the personal files and show one block, with `not set` for a missing value:

```markdown
## Personal setup - current values

- Language (`CLAUDE.local.md`, `agent_language`): {ru|en|not set}
- Clients (`memory-bank/model-selection.local.yaml`, `client`): {value|not set}
- Available models (`available_models`): {list|not set}
- Worktree provider (`memory-bank/git.local.yaml`, `worktree_provider`): {value|not set}
```

On a re-run every question below offers "keep current" as the first option; an empty answer keeps the value.

### 2. Language

```markdown
## Language

1. **ru** - responses in Russian
2. **en** - responses in English

Type a number.
```

Write the answer as the line `agent_language: ru|en` of `CLAUDE.local.md`; replace an existing line, keep every other
line of the file.

### 3. Clients and models

Ask which clients this developer uses (client ids of `.specsmd/aidlc/model-catalog.yaml`). For each client run the
`model-setup` skill in personal mode:

```text
aidlc-models discover --client <client-id> --personal [--probe]
aidlc-models discover --client <client-id> --personal --available <id>[,<id>...]
```

The command writes `memory-bank/model-selection.local.yaml` (`available_models`, `unavailable_models`). Offer the
probe; run it only when the developer confirms. When the developer declines, write the file with the single line
`schema: aidlc-models-local/v1`, so the question is not repeated.

### 4. Personal keys

Offer only the keys that the classification allows in a personal file and that the developer may want to change:

- `execution.local.yaml`: `backend`, `cost`, `max_parallel_bolts`, `verifiers_per_bolt`, `max_parallel_refuters`,
  `min_free_memory_mb`, `tests`
- `autonomy.local.yaml`: `notify`
- `model-selection.local.yaml`: `client`, `executor`

Show each key with its current value and accept an empty answer as "keep". Never offer a `project` key.

### 5. Worktree provider

```markdown
## Worktree provider

1. **orca** - worktrees managed by the Orca IDE
2. **git** - plain `git worktree`

Type a number or press Enter to keep the current value.
```

Write `worktree_provider` (class `both`) to `memory-bank/git.local.yaml`, with `schema` unchanged when the file
exists.

### 6. Summary

List the files written and the keys changed, and state that personal files are git-ignored and were not staged.

---

## Error Handling

- `aidlc-models` fails: show the first line of the message, skip the model questions, continue with the others.
- A personal file does not parse: show the file and the parse error, do not overwrite it.

---

## Test Contract

```yaml
input: answers of the developer, current personal files
output: CLAUDE.local.md and memory-bank/*.local.yaml changed only for answered keys
checkpoints: 0 (setup process with inline confirmations)
```
