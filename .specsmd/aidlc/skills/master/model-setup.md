# Skill: Model Setup

---

## Goal

Discover the models a client offers and write them as tier candidates and effort levels: into the project rules
`memory-bank/model-selection.yaml` (project mode, the same step as `project-init` step 8) or into the personal,
git-ignored `memory-bank/model-selection.local.yaml` (personal mode). Re-run it when the client ships new models,
when `aidlc-models doctor` warns that discovery is older than `discovery.max_age_days`, or when a launch failed
with an unknown model.

Model ids are never written into skills, the catalogue or source code; they come only from this skill.

---

## Input

- **Required**: the client ids to set up (keys of `clients` in `.specsmd/aidlc/model-catalog.yaml`, for example
  `claude-code`, `codex`)
- **Required**: the mode: `project` (team rules, committed) or `personal` (what this developer can use)
- **Optional**: an existing `memory-bank/model-selection.yaml` (project mode updates `clients.<client-id>` only; other
  keys such as `constraints`, `stages` and `prices` are kept)

---

## Process

### 1. Choose the Clients

Ask which clients the team (project mode) or the developer (personal mode) uses. Discover only those clients.

### 2. Build the Candidate File (project mode)

For each client:

1. If its catalogue entry defines `list_command`, the command lists the candidates itself; go to step 4 without a
   candidate file, or prepare a file only to give tiers and effort levels to listed ids.
2. Otherwise read the client's **current official model documentation** (fetch it now; do not rely on remembered
   model names). Collect every model the client accepts in the form its executors need: for a client whose
   `native_model_kind` is `alias` (`claude-code`), the aliases accepted by its native subagents; otherwise the
   provider model ids accepted by its `--model` option.
3. Propose for each model one or more tiers (`fast`, `standard`, `deep`) and the abstract effort levels it supports
   (`low`, `medium`, `high`, `max`), and the mapping of abstract effort to the client's effort values.
4. Write the file outside the repository (for example in a temporary directory), schema
   `aidlc-models-candidates/v1`:

   ```yaml
   schema: aidlc-models-candidates/v1
   client: <client-id>
   effort: { low: <client value>, medium: <client value>, high: <client value>, max: <client value> }
   models:
     - id: <model id or alias>
       tier: <tier>                 # or a list of tiers
       effort: [low, medium, high, max]
       doc_url: <https URL of the documentation page>
       source: docs                 # docs | manual
   ```

   The order of the models inside a tier is the order of preference: resolution takes the first available
   candidate of the tier.
5. **Offline machine**: when the documentation cannot be read, ask the human to enter the models, tiers and effort
   levels and write them with `source: manual`.

### 3. Confirm

Present the proposal per client and wait for the answer:

```text
### Proposed models: {client-id}

- deep: {models} (effort {levels})
- standard: {models} (effort {levels})
- fast: {models} (effort {levels})
- effort mapping: low -> {value}, medium -> {value}, high -> {value}, max -> {value}
- source: {doc URL | manual}

1 - **Confirm**: write these tiers
2 - **Change**: edit tiers, models or effort levels
3 - **Skip**: do not set up this client
```

Then offer the probe: one minimal non-interactive call per candidate with the catalogue `probe_command` (a short
timeout, the output is discarded; it may use a small amount of the client's quota). Run it only when the human
confirms.

### 4. Discover

Project mode:

```text
aidlc-models discover --client <client-id> --candidates <file> [--probe]
```

Personal mode (what this developer can use; `available_models` is one list for all clients, so run it for every
client in use):

```text
aidlc-models discover --client <client-id> --personal --probe
aidlc-models discover --client <client-id> --personal --available <id>[,<id>...]
```

Exit codes: 0 written; 4 only probe failures (the result is written and marks the failed models); 5 configuration or
input error (nothing written, show the message). Candidate ids must match `^[A-Za-z0-9._:/@-]+$` and must not start
with `-`.

### 5. Check

Run `aidlc-models doctor [--client <client-id>]` and show its table and warnings. Project mode: every built-in stage
must resolve; add or edit `constraints`, `stages` and `prices` by hand when the team needs them. In project mode,
commit `memory-bank/model-selection.yaml`. Never stage or commit `memory-bank/model-selection.local.yaml`; it is
git-ignored and the repository guards refuse it.

---

## Output

```markdown
## Model Setup Complete

- ✅ **{client-id}**: deep {models}, standard {models}, fast {models} - written to {file}
- ⚠️ **{client-id}**: probe failed for {models}
- ⏭️ **{client-id}**: skipped

### Doctor
{result line and warnings}
```

---

## Transition

- → **Master Agent** menu after completion
- → **Construction Agent** when a bolt was waiting for model discovery

---

## Test Contract

```yaml
input: clients in use, mode (project | personal), confirmed candidates
output: clients.<client-id> in memory-bank/model-selection.yaml, or availability in memory-bank/model-selection.local.yaml
checkpoints: 1 per client (confirmation of tiers and effort levels; probe confirmation)
```
