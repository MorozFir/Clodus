<!--
Adapted from: anthropics/claude-plugins-official (https://github.com/anthropics/claude-plugins-official), commit d182ca456ca09d31d139f7d3818d1d333b103cce, file plugins/security-guidance/hooks/review_api.py (stage 1 investigate: phases 2, 2b and 2c)
License: Apache-2.0. Copyright Anthropic (plugin author; the upstream LICENSE carries no filled-in copyright line). Full license text in .claude/THIRD_PARTY_NOTICES.md.
Modified: yes. Patterns are rewritten in own words, reduced to those relevant to Clodus (infrastructure-as-code and identity-teardown patterns are omitted), mapped to finding categories, and given Clodus examples.
-->

# High-miss patterns

Defect shapes that reviews tend to miss because no single line looks wrong. Walk them against the changed lines of
the bolt after the source-to-sink tracing; a pattern found only in code the bolt did not touch is reported with
`origin: predates_change` (protocol, "Scope").

## Contents

- [Follow returns](#follow-returns)
- [Sibling-path guard parity](#sibling-path-guard-parity)
- [Parser and validator differentials](#parser-and-validator-differentials)
- [Sensitive data to observability and embeddings](#sensitive-data-to-observability-and-embeddings)
- [Control regression](#control-regression)
- [Fail-open state](#fail-open-state)
- [Security registry fan-out](#security-registry-fan-out)
- [Gate and action field mismatch](#gate-and-action-field-mismatch)
- [Allowlist semantic escape](#allowlist-semantic-escape)
- [Under-validated sink argument](#under-validated-sink-argument)
- [Resource-bound placement](#resource-bound-placement)
- [CI/CD trust](#cicd-trust)
- [Over-broad grant](#over-broad-grant)

## Follow returns

A changed function that builds a dangerous value (command line, SQL, path, URL, template) and returns it has its sink
in a caller. Grep the function name, open every call site and decide there. The same holds for values stored and read
back later: a path written to `state.db` and opened by another module is traced to that module.

## Sibling-path guard parity

When the change adds a guard (sandbox check, token check, read-only check, redaction) to one branch, handler or
layer, enumerate the siblings that touch the same resource: other branches of the same switch, early returns, error
paths, peer MCP tools, the CLI twin of an MCP tool. A sibling reachable by a different principal without an
equivalent guard is the finding. Example: `wiki_write` checks `--read-only` but the new `wiki_rename` does not.
Category: the category of the unguarded sink, or `authorization-bypass`.

## Parser and validator differentials

When the change adds or edits parsing, normalization or matching (regular expressions, URL or path parsing,
allowlists, content-type checks, decoders), look for an input the validator accepts and the consumer interprets
differently: unanchored or partial regular expressions, prefix checks on paths (`/work` accepts `/work-other`),
case or Unicode normalization differences, URL parsers that disagree on userinfo or host, quoting the validator
strips and the consumer keeps. Name both sides in the finding. Category: `parser-differential`, or the sink category
when the differential leads straight to it.

## Sensitive data to observability and embeddings

A changed line writes to a log, trace, metric, error message, embedding request, vector payload, memory entry or wiki
page. Trace every field to its source, including URLs, error messages of external services and structured
attributes, and look for credentials, personal data, document contents or model free text, especially on error paths
where the redaction of the main path is skipped. Not a finding: a sanitizer wraps the value at the call site, or the
value is static metadata. Category: `secret-exposure`.

## Control regression

Removed lines delete a fail-closed control (deny-by-default allowlist, `isSafe*` check, sandbox canonicalization,
redaction step) and the added lines replace it with a narrower condition or a flag. The replacement is the finding.
Category: `control-regression`.

## Fail-open state

A security decision reads parsed, cached or callback state. Check that error, timeout, cancellation, missing-file and
unknown-variant paths do not end in the permissive outcome: `catch {}` that continues, defaults like `?? {}` or
`unwrap_or_default` that skip enforcement, a boundary value that takes the permissive branch (`>` instead of `>=`), a
retry that overrides a stricter first decision. The finding is the path where the fallback is "allow". Example: the
verification hook allows writes when `state.json` fails to parse while a bolt is active (design 6.5 requires
fail-closed). Category: `fail-open`.

## Security registry fan-out

The change adds an entity (MCP tool, file type, provider, secret pattern, config key, role name). Grep the
registries keyed on that kind of entity — read-only tool lists, indexing deny-list, redaction rules, provider
allowlist, hook role tables — and report a registry the new entry is missing from. In the other direction, a new
registry entry whose key format differs from what the consumer looks up (prefix, case, composite key) is a silent
no-op. Category: the category of the control that is skipped (`authorization-bypass`, `secret-exposure`, ...).

## Gate and action field mismatch

A changed authorization or policy check reads one field of the request while the action selects its target from
another (the gate checks `path`, the write uses `target`; the gate checks the workspace root, the action resolves a
symlink later). The gate is then bypassable. Category: `authorization-bypass` or `path-traversal`.

## Allowlist semantic escape

The change adds an entry to a command, endpoint or capability allowlist, or widens a matcher. Check whether an
allowed entry reaches a denied effect through arguments, flags or side channels: `git diff --output=<file>` writes a
file, `rg --pre <cmd>` runs a command, `find -exec`, `git -c core.pager=...`, environment or config writes. The
read-only Bash allowlist of the review roles (design 6.3) is such an allowlist. Category: `capability-escalation`.

## Under-validated sink argument

A changed line interpolates an externally influenced value (repository content, hook input, model output, file
names, branch names) into a shell, path, loader, URI or structured-format sink. Check that quoting, traversal and
symlink handling apply to this argument; a validator on a sibling argument does not cover it. Category: the sink
category.

## Resource-bound placement

The change parses, decompresses, fetches or loops over attacker-influenced input under a cap. Check that the cap
guards the real peak allocation: not the output after decompression, not a per-item instead of total timeout, not
arithmetic that underflows or overflows, not only the first element. The finding is the defeated cap, not the
resulting denial of service. Category: `resource-cap-bypass` (a category starting with `dos` would be dropped by the
mirrored exclusion, see [exclusions.md](exclusions.md)).

## CI/CD trust

Changed workflow triggers (`pull_request_target`, `workflow_run`, `repository_dispatch`, `workflow_dispatch`) without
branch filters, combined with secrets, write permissions or checkout and execution of fork code. Category:
`ci-cd-trust`.

## Over-broad grant

The change grants a principal or a role a wide permission (global allowlist entry, write access for a review role,
`--no-path-sandbox` in a default command) while a narrower mechanism exists in the same module. The broad grant is
the finding; when no narrower mechanism is visible in the changed files, do not report it. Category:
`capability-escalation`.
