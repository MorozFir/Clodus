---
name: aidlc-verifier-create
description: Creates a custom verifier of the verification loop - asks the id, focus, what counts as a finding, evidence bar and model tier, writes the agent definition `.claude/agents/aidlc-<id>-verifier.md`, registers it in `memory-bank/verification.yaml` and optionally `memory-bank/model-selection.yaml`, and runs `aidlc-gate verifier check`. Use when a project needs a review focus beyond the security, functional and edge-case roles.
---

# Create a verifier

A custom verifier is a review role registered next to the built-in roles `security`, `functional` and `edge-case`.
A bolt selects it through `verification.roles` in `bolt.md` or through `default_roles` in
`memory-bank/verification.yaml`. This skill creates the three parts of a verifier: the agent definition, the registry
entry and the model stage. Documentation: `docs/en/verification/registry.md`.

## Step 1: ask

Ask the user for these five inputs, one question each, and wait for the answers. Do not invent values.

1. `id` - kebab-case, for example `performance`. It names the role, the report file `<id>.json` and the model stage
   `verify.<id>`.
2. Focus - the review area in one or two sentences.
3. What counts as a finding - the defects the role reports and the ones it leaves to other roles.
4. Evidence bar - what a finding must carry beyond the shared evidence rules of `aidlc-verifier-protocol`
   (for example a measurement, a call path or a reproduction).
5. Model tier - `fast`, `standard` or `deep`; default `standard`.

## Step 2: refuse before writing

Check all of these before any file is written; report every violation at once and stop without changes.

- `id` matches `^[a-z0-9]+(-[a-z0-9]+)*$`.
- `id` is not a built-in or reserved role: `security`, `functional`, `edge-case`, `refuter`, `gate`.
- `id` is not an id of `verifiers` in `memory-bank/verification.yaml`.
- `.claude/agents/aidlc-<id>-verifier.md` does not exist. An existing definition is never overwritten or edited by
  this skill; ask the user to choose another id or remove the file themselves.

## Step 3: write the agent definition

Create `.claude/agents/aidlc-<id>-verifier.md` from [references/agent-template.md](references/agent-template.md).
Fill the placeholders from the answers. The definition keeps:

- frontmatter `name: aidlc-<id>-verifier`, a `description`, `tools: Read, Grep, Glob, Bash, Write`, `maxTurns: 60`,
  `model` of the chosen tier (`haiku` fast, `sonnet` standard, `opus` deep) and `skills` `aidlc-verifier-protocol`,
  `aidlc-findings-format`;
- the ten sections of `aidlc-verifier-protocol` in order: `<role>`, `<context>`, `<inputs>`, `<scope>`, `<method>`,
  `<reporting_rules>`, `<severity_rubric>`, `<confidence_rubric>`, `<examples>` (one `report` and one
  `do_not_report`), `<output_format>`;
- output schema `aidlc-findings/v1`, written to the output path given by the task, with the role set to `<id>`.

Keep the file at or below 200 lines.

## Step 4: register

1. Append to `verifiers` in `memory-bank/verification.yaml` (create the key when absent; keep the existing comments):
   `{ id: <id>, agent: aidlc-<id>-verifier, description: "<focus in one line>" }`.
2. Add `<id>` to `default_roles` only when the user asks for it; `required_roles` is changed only on request.
3. Optional, when the user wants a tier or effort other than the default `standard`: add
   `verify.<id>: { tier: <tier> }` under `stages` in `memory-bank/model-selection.yaml` (an `effort` key is allowed).
   Without it the role uses the catalogue default, tier `standard`.

## Step 5: check

Run `aidlc-gate verifier check --id <id>` and show its output to the user unchanged. A failure lists what is missing
(registry entry, agent definition, model stage); fix the listed item and run the check again. Finish by telling the
user how to select the role for a bolt: `verification.roles: [security, <id>]` in `bolt.md`.
