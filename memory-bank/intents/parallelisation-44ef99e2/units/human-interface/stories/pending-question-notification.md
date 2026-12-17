---
id: pending-question-notification
unit: human-interface
intent: parallelisation-44ef99e2
status: complete
priority: should
created: 2026-10-19T18:15:00.000Z
assigned_bolt: human-interface-questions-44ef99e2
implemented: true
---

# Story: pending-question-notification

## User Story

**As a** developer who is away from the coordinator terminal while bolts run
**I want** a desktop or push notification when a question waits for my answer
**So that** parallel bolts do not stall for hours on a question I have not seen

## Acceptance Criteria

- [ ] **Given** `memory-bank/autonomy.yaml` with `notify: {enabled: true, command: ["notify-send", "AI-DLC {kind}", "{bolt}: {question}"]}`
  and a question with `needs: human`, **When** `aidlc-run inbox` shows it for the first time, **Then** the command runs
  once with the placeholders replaced, and a line `{"v":1,"type":"notified","id","at","channel":"command","status":"ok"}`
  is appended
- [ ] **Given** a question with `needs: coordinator` at the effective level, **When** it is shown, **Then** no
  notification command runs and no `notified` line is appended
- [ ] **Given** a question still pending after `notify.repeat_after_s` (default 1800) since its last `notified` line,
  **When** `inbox` runs again, **Then** one more notification is sent; with `repeat_after_s: 0` it is sent only once
- [ ] **Given** no `notify` block, **When** a human question is shown, **Then** `notify-send` is used when it is on
  `PATH`, otherwise the terminal bell (`\a`) is written to stderr, and the `notified` line names the channel
  (`notify-send` or `bell`); **given** `notify.enabled: false`, **Then** nothing is sent and no line is appended
- [ ] **Given** the notification command exits non-zero, is missing, or runs longer than 5 s, **When** `inbox` runs,
  **Then** `inbox` still exits 0 with its normal output, writes one warning to stderr, and the `notified` line has
  `status: failed` with the error
- [ ] **Given** a question text `$(touch /tmp/x) ; rm -rf ~`, **When** the notification command runs, **Then** each
  argv element is passed to the process directly (no shell), the text arrives as one argument, and no file is created
- [ ] **Given** `notify.command` is not a non-empty list of strings or a placeholder other than `{id}`, `{kind}`,
  `{bolt}`, `{stage}`, `{question}`, `{intent}` is used, **When** the level or settings are resolved, **Then** the
  command exits 5 naming `notify.command`

## Technical Notes

- Settings live in the `notify:` block of `memory-bank/autonomy.yaml` (`autonomy-level-setting` owns the schema); a
  push channel is any program, for example `["ntfy", "publish", "<topic>", "{question}"]`, documented in
  `methodology-docs`.
- Process launch through `src/shared/exec.ts` (argv array, timeout); no `sh -c`.
- Notifications are sent from the coordinator only (`inbox` is denied to workers by `worker-human-only-guard`).
- The `notified` lines give the `process-metrics` unit the time from ask to first notification.

## Dependencies

### Requires
- coordinator-inbox
- decision-kind-rules (`needs: human|coordinator`)
- autonomy-level-setting (settings file)

### Enables
- None

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Many questions shown in one `inbox` call | One notification per question; at most 5 per call, then one summary notification "N more pending" |
| Headless host without a desktop session | `notify-send` fails, `status: failed`; an explicitly configured command never falls back to the bell |
| Question answered between show and notify | No notification |
| Clock moved backwards | Repeat interval uses the later of the stored and current time; no burst of repeats |

## Out of Scope

- Claude Code's own idle notifications
- Mobile app or web integration beyond invoking a configured program
