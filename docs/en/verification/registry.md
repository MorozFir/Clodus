# Verifier registry and selection

[Русский](../../ru/verification/registry.md)

## 1. Purpose

The verifier registry makes the set of review roles of the verified construction loop configurable. The three built-in
roles `security`, `functional` and `edge-case` are always registered; a project adds custom roles in
`memory-bank/verification.yaml`, and each bolt selects the roles it runs. The roles themselves are described in
[Verifier and worker roles](roles.md), the loop in [Verified construction loop](loop.md).

## 2. Registry keys

Keys of `memory-bank/verification.yaml`:

| Key | Meaning | Default |
|-----|---------|---------|
| `verifiers` | List of custom roles `{ id, agent, description }` | empty |
| `default_roles` | Selection of a bolt without `verification.roles` | `[security, functional, edge-case]` |
| `required_roles` | Roles every selection must contain | `[security]` |

Rules of a `verifiers` entry:

- `id` is kebab-case and is not `security`, `functional`, `edge-case`, `refuter` or `gate`; ids are unique.
- `agent` is the name of the agent definition `.claude/agents/<agent>.md`; names are unique and differ from the
  built-in agents.
- `description` is a non-empty one-line text.
- Unknown keys are refused.

A custom role gets the model stage `verify.<id>` (tier `standard`); `memory-bank/model-selection.yaml` may override it
under `stages`. A custom role has no role-specific report rules: only the common `aidlc-findings/v1` shape applies.

## 3. Selection per bolt

The roles of a bolt come from `verification.roles` in `bolt.md`; without it, from `default_roles`. The selection must be
non-empty, contain only registered roles and contain every role of `required_roles`; otherwise `aidlc-gate init` fails
before it writes anything. The result is stored in the loop state snapshot at `init`, so a running bolt keeps the registry
it started with. `expect`, `ingest` and `status` use the selected roles; the verify stage starts one run per selected
role. The limit `verifiers_per_bolt` is applied by the coordinator over the selected roles.

## 4. Required roles

`required_roles` guards against a selection that drops a mandatory review. With the default `[security]`, a bolt that
selects only `functional` is refused at `init`. A project that wants `functional` on every bolt sets
`required_roles: [security, functional]`.

## 5. Skill aidlc-verifier-create

The skill `.claude/skills/aidlc-verifier-create/SKILL.md` creates a verifier:

1. Asks the id, focus, what counts as a finding, evidence bar and model tier.
2. Refuses an id that is not kebab-case, collides with a built-in, reserved or registered role, or whose agent definition
   already exists; an existing definition is never overwritten.
3. Writes `.claude/agents/aidlc-<id>-verifier.md` with the section structure of `aidlc-verifier-protocol`, output
   `aidlc-findings/v1` and tools `Read, Grep, Glob, Bash, Write`.
4. Adds the entry to `verifiers` and, on request, `verify.<id>` under `stages` of `memory-bank/model-selection.yaml`.
5. Runs `aidlc-gate verifier check --id <id>` and shows the result.

## 6. Example

Add the role `performance`.

`memory-bank/verification.yaml`:

```yaml
verifiers:
  - { id: performance, agent: aidlc-performance-verifier, description: "Performance review" }
default_roles: [security, functional, edge-case]
required_roles: [security]
```

`memory-bank/model-selection.yaml` (optional):

```yaml
stages:
  verify.performance: { tier: deep }
```

Check:

```text
$ aidlc-gate verifier check --id performance
verifier performance: registry entry, agent definition and model stage are in place
```

Select it for one bolt in `bolt.md`:

```yaml
verification:
  roles: [security, performance]
```

## 7. Operational notes

- A registered verifier without its agent definition or model stage fails `aidlc-gate verifier check`; run it after
  every change of the registry.
- Removing a role from the registry does not change the snapshot of a running bolt.
