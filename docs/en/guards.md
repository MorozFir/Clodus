# Harness guards

[Русский](../ru/guards.md)

## 1. Purpose

The guards of the intent `harness-guards-6d7e2dab` keep a role run from changing an external system without a human, keep the
topic branch green, keep secrets and unwanted content out of commits, make unattended spending and approvals visible, and
pin external dependencies. This page is the index of the guards, the supply chain checks and the accepted limits.

## 2. Guards and where they are described

| Guard | Behavior | Page |
|-------|----------|------|
| MCP tool policy and one-shot grant | An MCP tool not listed in `memory-bank/mcp-policy.yaml` is denied in every permission mode; a human allows one call with `aidlc-run mcp grant --tool <name>` | [Verification configuration](verification/configuration.md), section 6.6 |
| Check configuration protection | A worker cannot change linter or type-check configuration unless its bolt owns the path; `intent finish` lists such changes in the MR/PR file | [Verification configuration](verification/configuration.md), section 6.7; [Command reference](git/cli.md), section 3.9 |
| Suite after each integration and before the MR | `aidlc-git integrate` rolls the merge back when `suite.commands` fail; `aidlc-git intent finish` needs a passing result for the tip; `--skip-suite --reason` is human-only | [Command reference](git/cli.md), sections 3.6 and 3.9; [Configuration](git/configuration.md) |
| Commit scans | `pre-commit` refuses secrets, invisible Unicode characters and personal paths in added lines; optional pinned `gitleaks` | [Guard rules and repository hooks](git/hooks.md), section 4.1 |
| Autonomous delivery | At intent level `autonomous` only `aidlc-git publish --intent <id> --confirm` and `aidlc-git pr merge --intent <id> --confirm` from the main session with an allowed target are delegated; `pr merge` requires the passing local suite result for the head commit, a mergeable MR/PR, `--match-head-commit` and the CI gate; the worker role refuses `--confirm`; release/hotfix, raw tools and targets in `main` stay human-only | [Guard rules and repository hooks](git/hooks.md), section 3; [Command reference](git/cli.md), section 3.12; [Git workflow](git/workflow.md), section 6.8 |
| Hardened push-mr and autonomy-level guards | `human-only` also denies `gh`, `glab` and `aidlc-git` lines whose command path, action or `--confirm` word comes from an expansion; a session write of the `autonomy:` key of `requirements.md` or of `default_level` in `memory-bank/autonomy.yaml` that changes the level is denied, and only the developer raises it with `! aidlc-run autonomy set ...` | [Guard rules and repository hooks](git/hooks.md), section 3 |
| Cost warning per bolt | A bolt over `cost.warn_usd_per_bolt` produces one warning event; nothing stops; unknown prices are reported as unknown | [Cost visibility](cost-visibility.md) |
| Cache metrics in the cost report | Hit rate per model and stage; cache writes split by TTL where recorded | [Cost visibility](cost-visibility.md) |
| Approval digest | A checkpoint approval and a question answer bind to the SHA-256 of the reviewed file and are refused when it changed | [Approval binding](approval-binding.md) |
| Audit log switch | `audit_log: off` in `memory-bank/execution.yaml` stops the per-action audit records | [Execution configuration](execution/configuration.md), section 3 |
| Worker launch | Readiness wait with `tui-idle`, `npm ci` of an isolated worktree, worker test processes without the worker role | [Execution configuration](execution/configuration.md), section 7 |

## 3. Supply chain

### 3.1 Dependency audit

```sh
make audit
```

The target runs the pinned `govulncheck` (`v1.11.0`, `GOVULNCHECK_VERSION` of the `Makefile`) for the root Go module and for
`bench/search`, then `npm audit` for the npm workspace. Every step runs; a finding or an error of any step makes the target
exit non-zero, and the output carries the advisory identifiers. The target needs network access, so it is not part of
`make check` and not part of the project suite; run it on demand and before a release.

### 3.2 Pinned container image

`deploy/compose.yaml` pins the SearXNG image by the digest of its multi-platform index
(`searxng/searxng:<tag>@sha256:<digest>`), so a moved tag cannot change what a rerun of `clodus setup` starts. The tag only
names the version. To update the image, change the tag and the digest together.

### 3.3 Dependency review skill

The skill `.claude/skills/aidlc-mcp-dependency-review` statically classifies MCP package references and container images in
`.mcp.json`, other MCP configuration and compose files, so that mutable references are seen before approval. It executes,
installs and resolves nothing. Use it when `.mcp.json` or a compose file is added or changed.

### 3.4 Third-party notices

`.claude/THIRD_PARTY_NOTICES.md` records the upstream sources whose text may be adapted, each pinned to one commit, with its
license terms and copyright line. The scope covers the adoption program, not only the verification loop. Skills of the
`community` kind are listed as not adaptable until their upstream license is read.

## 4. Accepted limits

- An MCP rule applies to the tools that reach the hook through the matcher `^mcp__`; a server that exposes a write under a
  listed name is outside the rule.
- The Bash form of the check configuration guard sees output redirects and `tee` only; other writes are refused later by
  `aidlc-git integrate`.
- The secret scan finds known shapes. An unknown shape passes unless the pinned `gitleaks` detects it. `gitleaks` is optional.
- The cost threshold warns and never stops a run. Subscription usage is a notional amount; a run with an unknown price is
  reported as unknown, never as zero.
- An approval digest proves that the file bytes equal those presented; it does not authenticate a writer who can replace the
  whole record, and no atomic locking is claimed between the comparison and a later change.
- The suite result belongs to a commit; a later commit invalidates it. `--skip-suite` records a reason and is a human decision.
- The main session and the developer share one process identity, so the `autonomous` delivery limits (main session, allowed target) are enforced by the hook; the worker-role refusal of `aidlc-git` and the hook checks of `AIDLC_ROLE` and `agentId` are the second line for worker processes.
- The `human-only` and `autonomy-level` guards do not read script files, and a write target held in a variable is not resolved, so a publish or a level write inside one is outside the rules.
- Global options in front of the `aidlc-git` command path (`aidlc-git --log-level debug publish --confirm`) are read as another command, so such a line is not classified as a publish or a merge.
- Details and open follow-ups of cost accounting: [Cost visibility](cost-visibility.md), "Known limitation".
