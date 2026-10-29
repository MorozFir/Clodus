---
id: autonomy-level-setting
unit: human-interface
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: human-interface-autonomy-44ef99e2
implemented: true
---

# Story: autonomy-level-setting

## User Story

**As a** developer running intents through the coordinator session
**I want** to choose the autonomy level of each intent when it is created, with the project level as the recommended default, and switch it during the intent
**So that** the coordinator applies one recorded policy instead of per-intent automation notes in personal memory

## Acceptance Criteria

- [ ] **Given** no `memory-bank/autonomy.yaml` and no `autonomy:` key in the frontmatter of
  `memory-bank/intents/<intent>/requirements.md`, **When** `aidlc-run autonomy get --intent <intent> --json` runs,
  **Then** it exits 0 and prints `{"intent":"<intent>","level":"supervised","source":"default"}`
- [ ] **Given** `memory-bank/autonomy.yaml` with `schema: aidlc-autonomy/v1` and `default_level: assisted` and an intent
  without `autonomy:`, **When** `aidlc-run autonomy get --intent <intent> --json` runs, **Then** it prints
  `"level":"assisted","source":"project"`; **Given** the intent frontmatter `autonomy: autonomous`, **Then** it prints
  `"level":"autonomous","source":"intent"` whatever the project default is
- [ ] **Given** an intent at level `assisted`, **When**
  `aidlc-run autonomy set --intent <intent> --level autonomous --set-by "<human>" --reason "<text>"` runs, **Then** it
  exits 0, the frontmatter key `autonomy` of `requirements.md` becomes `autonomous` while every other frontmatter key
  and the body stay byte-identical, one line
  `{"v":1,"type":"autonomy-change","intent":"<intent>","scope":"intent","from":"assisted","to":"autonomous","set_by":"<human>","reason":"<text>","at":"<YYYY-MM-DDTHH:MM:SSZ>"}`
  is appended to `memory-bank/intents/<intent>/events.jsonl`, and the next `autonomy get` returns `autonomous`
  without a coordinator restart
- [ ] **Given** `aidlc-run autonomy set --project --level assisted --set-by "<human>"`, **When** it runs, **Then**
  `memory-bank/autonomy.yaml` is written atomically with `default_level: assisted` and an entry
  `{from, to, set_by, reason, at}` appended to its `history:` list; the file is created with `schema: aidlc-autonomy/v1`
  when absent
- [ ] **Given** two intents of one project with `autonomy: supervised` and `autonomy: autonomous` in their
  `requirements.md`, **When** `aidlc-run autonomy get` runs for each, **Then** each prints its own level with
  `"source":"intent"`, and `aidlc-run autonomy get --project --json` prints the project default with the field
  `"recommended":true`
- [ ] **Given** a set to the level already in effect at that scope, **When** the command runs, **Then** it exits 0,
  prints `unchanged`, and neither the file nor `events.jsonl` changes
- [ ] **Given** an unknown level (for example `full`), a missing `--set-by`, both or neither of `--intent` and
  `--project`, or an intent directory that does not exist, **When** `autonomy set` runs, **Then** it exits 2 with a
  message naming the problem and no file changes
- [ ] **Given** `memory-bank/autonomy.yaml` with an unknown `schema`, a key other than `schema`, `default_level`,
  `history` and `notify`, or an invalid `default_level`, or an
  intent frontmatter `autonomy:` value outside the three levels, **When** `autonomy get` or any command that resolves
  the level runs, **Then** it exits 5 naming the file and the key, and never falls back silently to another level
- [ ] **Given** this repository after the bolt, **When** `memory-bank/autonomy.yaml` is read, **Then** it exists with `schema: aidlc-autonomy/v1` and `default_level: assisted` (CP3 decision 1)

## Technical Notes

- New module under `integrations/specsmd/src/run/autonomy/` (the `aidlc-run` command tree and its stubs come from
  `bolt-runner-contract`); frontmatter read/write through `src/shared/frontmatter.ts`, atomic writes through
  `src/shared/fs-atomic.ts`, timestamps in the seconds format of `aidlc-gate` (`src/hook/hook-cli.ts` `defaultNow`).
- Project settings style follows `memory-bank/model-selection.yaml` (`schema:` line first, hand-editable keys).
- Resolution order: intent frontmatter -> project file -> `supervised`. The level is resolved at every call, so a
  switch takes effect for the next decision; decisions already recorded keep the level they were taken under
  (`decision-record`).
- The level replaces the per-intent automation memory files (`git-workflow-full-automation.md`,
  `model-selection-full-automation.md`, `researcher-agent-full-automation.md`, `gate-test-scan-each-full-automation.md`,
  `procedural-approvals-delegated.md`); reducing them to pointers is done in `methodology-docs`.
- Exit codes follow the `aidlc-run` table defined in `bolt-runner-contract` (0 ok, 2 usage, 3 refused, 5 config).
- `events.jsonl` writer (append under lock) is introduced by `decision-record` and shared with `question-event-log`.

## Dependencies

### Requires
- bolt-runner-contract (bolt-execution): `aidlc-run` command tree, exit code table

### Enables
- decision-kind-rules
- decision-record
- worker-human-only-guard (`autonomy set` is denied to workers)

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| `requirements.md` without frontmatter (legacy intent) | `get` resolves from project or default; `set --intent` exits 2 naming the missing frontmatter |
| `autonomy:` present but empty (`autonomy:` with no value) | Exit 5, invalid value, same as an unknown level |
| Level written in another case (`Autonomous`) | Exit 5; levels are lowercase literals only |
| Two `set` calls at the same time on one intent | Both serialize on the event log lock; the final frontmatter equals the last recorded `to`; two change lines exist |
| `--reason` omitted | Allowed; the event line carries `"reason":null` |
| `autonomy.yaml` deleted mid-intent | Next `get` falls back to intent value or `supervised`; no error |

## Out of Scope

- Rules per decision kind (`decision-kind-rules`)
- Who may run `autonomy set` (`worker-human-only-guard`)
- Editing the personal memory files and skill text (`methodology-docs`)
