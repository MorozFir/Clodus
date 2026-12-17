---
stage: report
bolt: bash-guard-hardening-parsing-ba4ddd98
created: 2026-10-11T19:30:10Z
---

# Verification Report - bash-guard-hardening

## Summary

- **Bolt**: bash-guard-hardening-parsing-ba4ddd98
- **Base commit**: a6fea6f37979e28621c5a2d02a13498e81271ac0
- **Reviewed tree**: d898072e59e8976c81226392497b663a34991de7 (last passing green gate, round 3 attempt 1; round 4 changed no code)
- **Rounds**: 4 (extra rounds granted: 1)
- **Last decision**: done (clean), after budget escalations at rounds 3 and 4 resolved by the human
- **Findings**: 0 OPEN, 15 FIXED, 0 REFUTED, 15 ACCEPTED

Scope: stories `guard-parsing-deferred-findings` (FR-1) and `hook-mode-umask` (FR-2). The 37 findings deferred by bolts git-guards-bash-rules-87d7fac1 and git-guards-repo-hooks-87d7fac1 are handled by the disposition table of `vc-01-plan.md`: 29 fixed in code with repro tests, 3 test-quality findings fixed in the tests, one proved by the existing `hooks-config` rule, four accepted with rationale.

## Rounds

| Round | Security | Functional | Edge-case | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|----------|---------|
| 1 | ok | ok | ok | 3 | fix | open-load-bearing, repro-required |
| 2 | ok | ok | ok | 1 | fix | open-load-bearing |
| 3 | ok | ok | ok | 1 | escalate | budget |
| 4 | ok | ok | ok | 0 | done | clean |

The round 4 decision `done` followed the human disposition of the open findings (budget escalation, extra round already used).

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass (planned) | `verification/gates/red-0-1.json` |
| green | 0 | 1 | 0 | pass | `verification/gates/green-0-1.json` |
| red | 1 | 1 | 0 | pass (findings) | `verification/gates/red-1-1.json` |
| green | 1 | 1 | 0 | pass | `verification/gates/green-1-1.json` |
| red | 2 | 1 | 0 | pass (findings) | `verification/gates/red-2-1.json` |
| green | 2 | 1 | 0 | pass | `verification/gates/green-2-1.json` |
| red | 3 | 1 | 0 | pass (findings) | `verification/gates/red-3-1.json` |
| green | 3 | 1 | 0 | pass | `verification/gates/green-3-1.json` |

- Changed-line coverage of the green gates: 0.9324, 0.9364, 0.9242, 0.8962 (threshold 0.8)
- Stability runs and flaky tests: as reported by the green gates; none failed
- Mutation: advisory, not run (no tool configured)

## Findings by Status

### OPEN

None.

### FIXED

- `f-07b9d07ec77c` (high) closeParen treats << inside $(( )) or ${ } of a substitution as a heredoc and hides the following lines
- `f-0e0c10db2cad` (low) Abbreviated --no-edit leaves edit set, so the scissors cut is applied although git opens no editor
- `f-14056386fa69` (high) Commit with $(cat <<'EOF') body holding an apostrophe is now denied
- `f-1c334d8f774a` (medium) git branch <topic> "$START" is now denied: start point treated as branch
- `f-2637582556d3` (high) closeParen and scan take << inside a (( )) arithmetic command as a heredoc and hide lines
- `f-32db5d9f828e` (medium) cd inside a background && list no longer applies to the commit of that list
- `f-4623f4a55c9b` (medium) git pull <remote> <src>:<protected> writes a protected branch unchecked
- `f-55aa048f53a0` (medium) --cleanup=scissors cuts the message although git keeps it without an editor
- `f-6354f9f2b6c5` (low) Abbreviated --no-edit does not reset the editor flag of the commit
- `f-63a279829456` (low) git pull <remote> <src>:<protected> has no refspec guard (sibling of fetch)
- `f-785358f1125f` (medium) Dynamic branch operand of branch -D/-m/-f and rebase <up> <branch> allowed
- `f-a9d368c972d2` (medium) << inside a bare (( )) or $[ ] arithmetic is still read as a heredoc and hides lines
- `f-b7e5d72f49bb` (medium) --cleanup=strip/scissors cuts the scissors tail that git keeps for -m/-F
- `f-d8ed68ef6cc8` (high) Dynamic branch operands of rebase, branch and push are not denied
- `f-db956c5568fc` (low) closeParen reads the second '<' of a here-string <<< as a heredoc

### REFUTED

None.

### ACCEPTED

- `f-4e5494fe4393` (medium, accepted) Parts of deferred findings have neither a fix test nor an accepted rationale Rationale: Variants without a static form (translated editor templates, comment character set by an earlier git config in the same line, trailer keys from a config file) stay best effort for the Bash guard; the commit-msg hook validates the final message file and the git guard denies the direct forms (EC-4, EC-11). Approved by Egor Morozov.
- `f-4eff5d88b52b` (high, deferred) braceDepth reset at a newline lets # inside a multi-line ${ } hide a substitution Rationale: Best-effort guard; the repository hooks (pre-commit, pre-push) reject the commits on protected branches and the pushes to protected refs that these parser differentials could hide; budget of the verification loop exhausted. Follow-up: fail-closed handling of ambiguous (( constructs in the Bash guard shell parser. Approved by Egor Morozov.
- `f-618d74f9cf25` (low, accepted) update-ref guard compares the literal ref name, not the ref it dereferences to Rationale: Low; indirect configuration or refspec source (option value, remote configuration, symbolic ref) of a best-effort guard; the same operation needs a prepared repository configuration and the direct forms are denied. Approved by Egor Morozov.
- `f-6c5888cdaff3` (low, accepted) commit-msg selects strip mode from template text inside a -F message file Rationale: Template-line heuristic of the commit-msg hook (design decision D8): a message file holding a template line is validated as strip, which is how an editor commit is stored; a plain -F file without a template line keeps mode message. Approved by Egor Morozov.
- `f-7e1afdfb8c33` (high, deferred) closeArithmetic takes a ((...) ... (...)) nested-subshell line for arithmetic and hides it Rationale: Best-effort guard; the repository hooks (pre-commit, pre-push) reject the commits on protected branches and the pushes to protected refs that these parser differentials could hide; budget of the verification loop exhausted. Follow-up: fail-closed handling of ambiguous (( constructs in the Bash guard shell parser. Approved by Egor Morozov.
- `f-83cb472e6ab1` (low, accepted) --cleanup=strip with the editor still cuts the scissors tail that git keeps Rationale: Low; combination of -e, --cleanup=strip and a scissors line is a git quirk outside the covered forms; the commit-msg hook validates the stored message. Approved by Egor Morozov.
- `f-99f69a9a7575` (low, accepted) fetch destinations from --refmap or -c remote.<r>.fetch are not checked Rationale: Low; indirect configuration or refspec source (option value, remote configuration, symbolic ref) of a best-effort guard; the same operation needs a prepared repository configuration and the direct forms are denied. Approved by Egor Morozov.
- `f-ab38f2d33e8f` (low, accepted) Branch operands built by brace expansion are treated as static literals Rationale: Low; brace expansion of a branch operand is an obfuscated form of a best-effort guard; direct literals, variables and command substitutions are denied, and the pre-push hook refuses pushes to protected refs. Approved by Egor Morozov.
- `f-b34ad7680d87` (high, deferred) Nested subshells written as ((a) && (b)) are taken as arithmetic and their commands vanish Rationale: Best-effort guard; the repository hooks (pre-commit, pre-push) reject the commits on protected branches and the pushes to protected refs that these parser differentials could hide; budget of the verification loop exhausted. Follow-up: fail-closed handling of ambiguous (( constructs in the Bash guard shell parser. Approved by Egor Morozov.
- `f-bb1412b7e80b` (low, accepted) commit-msg now cuts at a scissors line for the commit template without verbose Rationale: Low; truncation at the scissors line applies only to a template-based file, where git itself writes the scissors line; the repository pre-push and pre-commit hooks and the human MR/PR review remain. Approved by Egor Morozov.
- `f-bc0fa296ded9` (low, accepted) rebase.updateRefs from GIT_CONFIG_* or an earlier git config is not seen Rationale: Low; rebase.updateRefs through GIT_CONFIG_* or an earlier git config in the same line is an indirect configuration source; the direct flag and -c forms are denied. Approved by Egor Morozov.
- `f-cb13b5fcda39` (low, accepted) branch -m case of the dynamic operand test is satisfied by the branch-name rule Rationale: Low; test-quality note. The move mode is covered by the round 2 test that denies a dynamic source operand with the unresolvable rule. Approved by Egor Morozov.
- `f-e083e84cdc2a` (low, accepted) fetch guard ignores --refmap=<refspec> and -c remote.<name>.fetch refspecs Rationale: Low; indirect configuration or refspec source (option value, remote configuration, symbolic ref) of a best-effort guard; the same operation needs a prepared repository configuration and the direct forms are denied. Approved by Egor Morozov.
- `f-e8cb40b4329c` (medium, deferred) Command substitution inside single quotes in arithmetic text is skipped Rationale: Best-effort guard; the repository hooks (pre-commit, pre-push) reject the commits on protected branches and the pushes to protected refs that these parser differentials could hide; budget of the verification loop exhausted. Follow-up: fail-closed handling of ambiguous (( constructs in the Bash guard shell parser. Approved by Egor Morozov.
- `f-ff0eb924e952` (high, deferred) # after a blank inside ${ } or $(( )) is read as a comment and hides the rest of the line Rationale: Best-effort guard; the repository hooks (pre-commit, pre-push) reject the commits on protected branches and the pushes to protected refs that these parser differentials could hide; budget of the verification loop exhausted. Follow-up: fail-closed handling of ambiguous (( constructs in the Bash guard shell parser. Approved by Egor Morozov.

### Pre-existing

Findings with origin predates_change (f-4623f4a55c9b, f-ff0eb924e952 multi-line form) are listed above as FIXED or ACCEPTED; they are advisory.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | locked test files | CP-B Egor Morozov |
| 2 | amendment | c-4cb2a0a1e789 | integrations/specsmd/src/hook/git-rules-findings-r3.test.ts | Egor Morozov |
| 3 | extension | f-14056386fa69, f-32db5d9f828e, f-4623f4a55c9b, f-55aa048f53a0, f-63a279829456, f-785358f1125f, f-b7e5d72f49bb, f-d8ed68ef6cc8 | integrations/specsmd/src/hook/guard-hardening-round1.test.ts | gate |
| 4 | extension | f-07b9d07ec77c, f-0e0c10db2cad, f-1c334d8f774a, f-6354f9f2b6c5, f-cb13b5fcda39, f-db956c5568fc | integrations/specsmd/src/hook/guard-hardening-round2.test.ts | gate |
| 5 | extension | f-2637582556d3, f-a9d368c972d2, f-ff0eb924e952 | integrations/specsmd/src/hook/guard-hardening-round3.test.ts | gate |

The amendment of epoch 2 resolved conflict c-4cb2a0a1e789 as `test-wrong`: an older assertion expected a deny reason without the `git guard [<rule-id>]:` prefix, which `guard-parsing-deferred-findings#EC-14` requires.

## Residual Risks

- The Bash guard stays best effort against obfuscated command lines. Three high parser differentials of `shell.ts` remain, accepted as deferred with the follow-up "fail-closed handling of ambiguous (( constructs in the Bash guard shell parser": f-7e1afdfb8c33 and f-b34ad7680d87 (nested subshells written without a space are read as arithmetic, a regression of fix round 3) and f-4eff5d88b52b (a line-start `#` inside an unclosed multi-line `${ }`); with f-ff0eb924e952 and f-e8cb40b4329c. Every command they can hide in the reported forms is a commit on a protected branch or a push to a protected ref, which the repository hooks `pre-commit` and `pre-push` reject.
- Accepted low and medium findings of rounds 1-3 (variants without a static form, indirect configuration sources of fetch and rebase, template heuristic of the commit-msg hook): see ACCEPTED.
- Accepted without code change: f-c08c4f51a6d3, f-54a9ad3a84f9, f-6a63b234e8d2, f-792316542899 (rationale in the disposition table of `vc-01-plan.md`).

## Manual Criteria

- `guard-parsing-deferred-findings#EC-15`, `#EC-16`: tests pass at red (restored allowed case, strengthened assertions, `--no-verify` with `-c core.hooksPath` denied by the existing `hooks-config` rule); checked by the functional verifier of rounds 1-4.
- `hook-mode-umask#AC-1`, `#EC-1`: `git-hook-wrappers.test.ts` run under `umask 002` and `umask 022`, 9 of 9 tests pass in both; the full suite runs in the green gates in a checkout with umask 002.
- `hook-mode-umask#AC-2`, `#EC-2`: `aidlc-git hooks status` already reports a hook without the executable bit as `incomplete` (`hooks.test.ts` EC-3, `hooks-mode.test.ts`); no production change was needed.

## CP-C Options

1 - **Approve**
2 - **Fix now**
3 - **Accept**
4 - **Defer**

Recommended: 1. Decision recorded at CP-C: see `construction-log.md` of the unit.
