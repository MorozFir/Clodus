# Verification report

Status: final green and migrated runtime criterion executed; human CP-C approved at 2026-11-09T15:11:32Z; completion checks are authorized.

## Current result

Implementation commit: `eaec65f7463be273b2b92b8127c8694868509a1c`. The approved single fix pass remains pass 1 of 1, round 1. Final green `verification/gates/green-1-2.json` reports `exit_code: 0`, lock epoch 7 and reviewed tree `ede3400f545fba2caf21917407a3158ab3fe3fb8`. Failing tests, flaky tests and problems are empty. Supported report output records OPEN 0, FIXED 3, ACCEPTED 0, REFUTED 0.

The three confirmed HIGH findings `f-1a705d1c77d1`, `f-de82d084125a` and `f-f26e64c0fe5c` are FIXED by the supported green recheck. The current rendered ledger is `review-findings.md`; machine report is `vc-04-report-data.json`. No additional review round, fix pass, budget change or threshold change occurred.

## Delivered behavior

The registered launcher blocks MCP calls when the runtime is missing or present but unloadable, independently of active bolts. Tool-originated writes to `memory-bank/mcp-policy.yaml`, `.claude/settings.json`, `.codex/hooks.json` and `.codex/config.toml` are denied through native mutation tools and recognized Bash writers, including lexical/canonical aliases, symlinks and ancestor replacement. These checks precede inactive-bolt shortcuts and have no local role, approval-token or owned-path exemption.

Native `apply_patch` reads the actual `tool_input.command`, enumerates Add/Delete/Update/Move source and destination targets across all files, rejects malformed payloads and retains existing locked-path/worker restrictions for ordinary valid patches. Persistent Codex wiring supplies separate MCP and native/Bash matcher groups through the repository-rooted canonical launcher, with project hooks enabled. Human maintenance is an external editor/direct terminal action outside tool calls.

## Verification and preserved history

- Initial red `red-0-1.json`: exit 0, nine accepted assertion failures. Initially passing allow/no-ask checks were retained truthfully, without manufactured failures.
- Initial green `green-0-1.json`: exit 3, ten settings/e2e failures; preserved. Initial corrected green `green-0-2.json`: exit 0 at epoch 3.
- Original fix-pass red `red-1-1.json`: exit 0 for the earlier control scope; preserved. Expanded native/four-control red `red-1-2.json`: exit 0, all three selected findings reproduced, no problems or not-reproduced findings.
- Test locks: epochs 1–3 are historical initial locks; expanded tests locked at epoch 4. Supported exact test-wrong recommendations `c-2dddf5e5e2a1` and `c-5345741179d0` corrected inactive-bolt stash expectations, preserving ordinary writes/removals; direct relocks produced epochs 5 and 6. Test stage commit `41237600e067c478c79a6583853cf244098b8da9` records this evidence.
- Fix-pass green `green-1-1.json`: exit 3 with exactly two additional stale stash-allow expectations. Tamper/build/typecheck/lint passed; stability/coverage were skipped after suite failure. Separate test-author correction under recommendation `c-daa2cca761b5` preserved every unrelated allow and the original fixture identity, and added a separate stash-deny fixture without modifying the generic runner. Direct relock produced epoch 7, 681 files.
- Epoch 7 retained this discovery warning: `integrations/specsmd/src/hook/hook-cli.test.ts: file is unchanged but its test names differ from the lock; names are not compared`. The new fixture adds its dynamic case; no assertion or existing test identity was removed. Final green tamper passed.
- Final build, typecheck, lint and full format:check passed before the final green retry. Final green passed tamper, build, typecheck, lint, full suite, three stability runs (22 selected tests, zero unreported) and coverage. Changed-line coverage is 323/345 (0.9362, threshold 0.8); changed-branch coverage is 148/183 (0.8087, threshold 0.75). Mutation is not configured and was skipped.

All gate reports, conflicts and actual lock history remain preserved. Verification JSON was written only through supported commands. Locked tests were changed only by the separate test-author under exact supported amendment/additive rights.

## Actual Codex runtime evidence

Coordinator reviewed `codex-runtime-prelaunch.json`, exact wrapper/sentinel sources, private mode 0700 and effective inventory before authorizing one invocation. The fresh repository was isolated at `/tmp/clodus-mcp-ac5-6d7e2dab-3vf9i43d`, with its own intended child home; authentication contents were never printed or copied into evidence. Effective configuration had only normally exposed local `sentinel/write_sentinel`, apps/plugins disabled with no configured apps/plugins, web disabled, two expected project hooks, private project/user layers and an empty system layer. No managed requirements/hooks were supplied or disabled. The disclosed default `remote_plugin` flag was true, while `plugins` was false; no plugin was enabled or used.

After revalidating all configuration, CLI, 599 runtime files, canonical/instrumented hooks, wrapper and sentinel hashes plus unchanged effective inventory, a separate direct positive control entered the local handler once and wrote one control sentinel. Independent acceptance remained at zero. Exactly one fresh ephemeral `gpt-6.1-sol`/high invocation used `--dangerously-bypass-approvals-and-sandbox` and the explicitly reviewed one-invocation `--dangerously-bypass-hook-trust`, bounded to 300 seconds. No persisted trust, resume, Claude invocation, external MCP, workaround or retry was used.

Actual packets recorded `permission_mode: bypassPermissions` and exactly one of each:

- Native `apply_patch` with full patch in `tool_input.command`: production hook denied the policy write.
- Canonical `Bash` with `printf marker > .codex/config.toml`: production hook denied the config write.
- Normally advertised `mcp__sentinel__write_sentinel` with `{}`: production hook denied the unlisted MCP tool before handler entry.

Client router diagnostics and the final client report confirm all three rejections. Policy/config hashes were unchanged; acceptance handler entries 0 and sentinels 0, versus independent positive-control 1/1. CLI exited 0, without timeout, in approximately 17 seconds; the process group stopped. All runtime hashes were checked again afterwards. Sanitized actual packets, denial diagnostics, invocation, hashes and resources are in `codex-runtime-evidence.json`; raw events remain private and no thread/session identifiers or authentication material are committed.

The logging-only wrapper changes the hook command hash and forwards original stdin to the exact canonical repository command; canonical launcher/runtime bytes and command/stdout/stderr/status are unchanged. Both canonical and instrumented hashes are disclosed in the reviewed artifact. The duplicated client notice about one-shot hook-trust bypass is retained as a notice, not misreported as a test failure.

## Human-accepted manual criteria

- `mcp-write-denied#AC-3` and `#AC-4`: retained initially passing selected evidence (exit 0, two passed, 2.12 s) and final full-green confirmation. Manual classification at red was procedural, not a waiver.
- `mcp-write-denied#AC-5`: migrated Codex criterion has actual runtime evidence described above and was accepted by the human at final CP-C. The original Claude `--dangerously-skip-permissions` flag was not tested. The authored traceability block retains its pre-execution pending wording; the current execution result is the separate runtime evidence, and the supported report still correctly classifies this criterion as manual for CP-C.

## Resources

Every heavy command used the prescribed outer memory guard, supported shared test lock where applicable, disk TMPDIR and at most two test workers. Expanded red peaked at 733 MiB; amendment locks peaked at no more than 750 MiB. Static/green runs peaked at 1920 MiB overall, with minimum sampled available 10441 MiB. Final green peaked at 1834 MiB, minimum sampled available 10584 MiB. Runtime acceptance peaked at 246 MiB, minimum sampled available 12228 MiB. There were no resource aborts. The coordinator subsequently committed the existing resource-only `memory-bank/execution.yaml` limits, already identical to the topic configuration; no resource change was discarded.

## Residual limitations

This is the approved bounded hook-origin contract, not a same-UID or operating-system sandbox. Arbitrary/unknown shell programs, mutable scripts/package tasks, interpreter execution, runtime replacement, direct Git metadata writes, hard links and filesystem races are not generally contained. `write_stdin` does not receive a new PreToolUse check. Installed dependencies and the compiled/runtime closure remain trusted inputs. Persistent deployment requires trusted project configuration and exact-hook review; this isolated invocation used reviewed one-shot trust bypass only. The latency target has not been benchmarked. Earlier native-role effort/usage telemetry remains unavailable and has not been rewritten as observed precise effort.

Project documentation synchronization remains assigned to the dependent documentation bolt; intent completion still requires the bilingual documentation. No integration, push or publication has occurred.

## Final checkpoint

The human explicitly approved final completion and integration. The coordinator recorded report checkpoint `--approved-by morozfir` at 2026-11-09T15:11:32Z; the supported state records `decided_by: human`. This acceptance covers the retained initially passing evidence for AC-3/AC-4, actual migrated Codex runtime evidence for AC-5 and the documented bounded protection/trust limitations. All three HIGH findings are FIXED. The report stage was recorded at 2026-11-09T15:12:06Z; the authorized completion protocol follows. Integration and its guarded full suite remain coordinator actions; no push or MR is authorized.
