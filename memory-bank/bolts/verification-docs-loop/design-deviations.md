---
bolt: verification-docs-loop
created: 2026-10-06T15:44:49Z
purpose: bolt-replan note (story verification-loop-guide, edge case "behavior differs between design and implementation")
---

# Design vs implementation: points documented as implemented

`docs/{en,ru}/verification/*.md` document the built tools of this branch. Where they differ from
`memory-bank/intents/verification-agents/design.md`, the documents follow the implementation. This bolt does not own
`design.md`; the list below is the input for its owner (`bolt-replan` / design update). Items 1 and 2 are already
recorded in design 4.3 and 4.14; items 3-10 are recorded only in construction walkthroughs.

| # | Design section | Design says | Implementation (documented) | Source |
|---|----------------|-------------|-----------------------------|--------|
| 1 | 4.3, 6.4 | state files written only by `aidlc-gate` | `aidlc-hook` writes `pending_outputs` counters, `failed` mark, stop marker and history under `verification/.lock`; lock wait 3 s, timeout allows the stop | design 4.3 accepted deviation; `src/hook/state-update.ts` |
| 2 | 4.14 step 7 | reviewed tree of scope files | tree of the whole work tree over `base_commit`, `memory-bank/` at base content | design 4.14; `verified-bolt-type-wiring` construction log |
| 3 | 4.8 | rows 5-8 use `LB(r)` | work set `W(r) = LB(r) + RR(r)` (repro-required: OPEN, introduced, non-advisory, `unverified`, severity >= medium); reason code `repro-required`; a failing repro confirms the finding | `verification-gates-loop-control` walkthrough; `src/gate/loop/decide.ts` |
| 4 | 4.7 step 7, 7.2 | `decide` prints `next: aidlc-gate phase --set extending-tests` | `decide` with `fix` sets `extending-tests` itself; read-only in `awaiting-human` | `verification-gates-loop-control` walkthrough |
| 5 | 4.14 step 6 | surviving mutants become advisory findings (`role: gate`) | listed under `gate_advisory` of `aidlc-gate report`, not in the ledger; no mutation command configured, step `skipped` | `verification-gates-loop-control` walkthrough; `src/gate/tests/green.ts` |
| 6 | 7.1 | command options | additional `init --reinit`, `ingest --failed-role`, `finding accept --force-critical`, `expect --role refuter` | `aidlc-gate --help` |
| 7 | 6.3 | write-like Bash commands guarded per phase | tree-wide commands (`git stash`, `git reset --hard`, `git clean`, `git apply`, `patch` without operand, `find -delete`, `xargs rm`) denied in every phase while a bolt is active | `verification-gates-hooks` walkthrough |
| 8 | 6.5 | internal error: deny writes on guarded globs | internal error with an active bolt denies every write tool call; Bash allowed | `verification-gates-hooks` walkthrough |
| 9 | 4.15 | config keys | optional profile keys `assertion_patterns`, `skip_patterns`, `mutation_format`; flat bolt override shorthands of `loop` and `thresholds` keys | `verification-gates-test-gates` walkthrough; `src/gate/tests/config.ts` |
| 10 | 5.9, Q9 | calibration thresholds open | thresholds recall >= 0.7, precision >= 0.8 (decision 9); results `pending` in `roles.md` until `verifier-agents-calibration` is merged, then the report link is added via `bolt-replan` | inception-log "Human review" |
