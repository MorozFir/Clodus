# `aidlc-findings/v1` - verifier report

One file per verifier role and round, written by the role to the path given in its task
(`verification/round-<r>/<role>.json` in the bolt directory). The machine-readable schema lives in
`integrations/specsmd/src/schema/findings.schema.json` and is applied by `aidlc-gate ingest`; this page is its
human-readable description and follows design section 8.1 of the `verification-agents` intent.

## Skeleton

```json
{
  "schema": "aidlc-findings/v1",
  "bolt": "<bolt-id>", "round": 1, "role": "security | functional | edge-case",
  "base_commit": "<sha>", "reviewed_tree": "<tree id>",
  "coverage": [{ "file": "src/x.ts", "verdict": "candidate | no-sink | reviewed | skipped", "note": "" }],
  "ac_verdicts": [{ "ref": "story-slug#AC-2", "verdict": "compliant | not_compliant | needs_human_verification",
                    "evidence": ["src/x.ts:40", "src/x.test.ts:12"] }],
  "previous": [{ "id": "f-3b9c0d1e2a4f", "state": "still-present | resolved | cannot-tell", "evidence": "src/x.ts:42" }],
  "findings": [{
    "category": "sql-injection | ac-not-met | standards-violation | unhandled-null | silent-failure | weak-assertion | ...",
    "rule": "CWE-89 | story-slug#AC-3 | standards/coding-standards.md#error-handling | null",
    "title": "SQL built by string concatenation from request parameter",
    "claim": "one sentence",
    "trigger": "concrete input or state",
    "impact": "who is harmed and how",
    "location": { "file": "src/repo/user.ts", "line_start": 42, "line_end": 47, "symbol": "findByEmail",
                  "snippet": "verbatim line" },
    "evidence": [{ "ref": "src/api/user.ts:18", "role": "source | sink | missing-guard | test | rule | spec", "note": "" }],
    "severity": "critical | high | medium | low | info",
    "confidence": 0.85,
    "origin": "introduced | predates_change",
    "spec_ref": "story-slug#AC-2",
    "repro": { "kind": "test | property | command | none", "language": "ts", "sketch": "failing test code" },
    "recommendation": "outcome-focused fix direction",
    "needs_decision": false,
    "attack": { "attacker": "unauthenticated caller", "gain": "read all rows" }
  }],
  "unknowns": [{ "question": "...", "why_unresolved": "..." }]
}
```

Values written as `a | b | c` list the allowed enum values; write exactly one of them.

## Top-level fields

| Field | Type | Meaning |
|-------|------|---------|
| `schema` | string | Always `aidlc-findings/v1`. |
| `bolt` | string | Bolt id from the task, for example `rag-indexer-chunking`. |
| `round` | integer >= 1 | Verification round from the task. |
| `role` | enum | `security`, `functional` or `edge-case`; the role that wrote the file. |
| `base_commit` | string | Commit the bolt started from (`base_commit` in `verification/state.json`), copied from the task. |
| `reviewed_tree` | string | Tree id from the last passing green gate report, copied from the task. |
| `coverage` | array | One entry per changed file (see below). |
| `ac_verdicts` | array | Functional role: one entry per criterion. Other roles: `[]`. |
| `previous` | array | One entry per finding of the previous ledger projection given in the task; `[]` in round 1. |
| `findings` | array | Findings of this role in this round; `[]` when there are none. |
| `unknowns` | array | Questions the role could not settle from the code; `[]` when there are none. |

### `coverage[]`

| Field | Type | Meaning |
|-------|------|---------|
| `file` | string | Repository-relative path of a changed file. |
| `verdict` | enum | `candidate` (security: at least one candidate issue), `no-sink` (security: no reachable sink in this file), `reviewed` (other roles: file analyzed), `skipped` (file not analyzed; say why in `note`). |
| `note` | string | Short reason or remark; `""` when there is nothing to add. |

The security role gives every changed file `candidate` or `no-sink`; this coverage forcing makes unread files
visible. The functional and edge-case roles use `reviewed` or `skipped`.

### `ac_verdicts[]` (functional role)

| Field | Type | Meaning |
|-------|------|---------|
| `ref` | string | Criterion reference `<story-slug>#AC-<n>` or `<story-slug>#EC-<n>`, exactly as listed in `vc-01-plan.md`. |
| `verdict` | enum | `compliant` (behavior present and tested), `not_compliant` (behavior missing or wrong; also add an `ac-not-met` finding), `needs_human_verification` (cannot be decided by reading code and tests). |
| `evidence` | array of string | `file:line` references to the code and tests that support the verdict. |

### `previous[]`

| Field | Type | Meaning |
|-------|------|---------|
| `id` | string | Finding id from the ledger projection, `f-` plus 12 hex digits (a regression record has a `-r<round>` suffix). |
| `state` | enum | `still-present` (the issue is still in the reviewed tree), `resolved` (the cited code no longer has the issue), `cannot-tell` (the code moved or changed so much that the question cannot be decided; explain in `evidence`). |
| `evidence` | string | `file:line` that shows the state, or a short reason for `cannot-tell`. |

### `unknowns[]`

| Field | Type | Meaning |
|-------|------|---------|
| `question` | string | The question that would settle a suspected issue. |
| `why_unresolved` | string | What information was missing (file outside the repository, runtime configuration, ...). |

## Finding fields

| Field | Type | Meaning |
|-------|------|---------|
| `category` | string | Kebab-case class of the issue, for example `sql-injection`, `path-traversal`, `prompt-injection`, `ac-not-met`, `standards-violation`, `weak-assertion`, `unhandled-null`, `silent-failure`. Part of the finding id: reuse the same category for the same issue in later rounds. |
| `rule` | string or null | What the finding violates: one CWE id for security (`CWE-89`), a criterion (`story-slug#AC-3`) or a standards anchor (`standards/coding-standards.md#error-handling`) for the other roles, `null` when nothing specific applies. |
| `title` | string | Short headline, at most about 80 characters. |
| `claim` | string | One sentence: what goes wrong. |
| `trigger` | string | The concrete input or state that makes it go wrong. |
| `impact` | string | Who is harmed and how, including the condition that would raise or lower the severity. |
| `location` | object | Where the issue is (see below). |
| `evidence` | array | `file:line` references read by the role, each with a role in the argument (see below). At least one entry. |
| `severity` | enum | `critical`, `high`, `medium`, `low` or `info` (rubric in `SKILL.md`). |
| `confidence` | number | Probability that the finding is real, in `[0,1]` (bands in `SKILL.md`). |
| `origin` | enum | `introduced` (caused or exposed by the bolt diff) or `predates_change` (already present at `base_commit`; reported for the record, never blocks). |
| `spec_ref` | string or null | Criterion the finding relates to, `<story-slug>#AC-<n>`; `null` when none. |
| `repro` | object | How to reproduce (see below). |
| `recommendation` | string | Outcome-focused fix direction, not a patch and not a style preference. |
| `needs_decision` | boolean | `true` when the correct behavior depends on a human choice (ambiguous criterion, conflicting requirements); the loop then escalates instead of fixing. |
| `attack` | object or null | Security role: who attacks and what they gain (see below). Other roles: `null`. |

### `location`

| Field | Type | Meaning |
|-------|------|---------|
| `file` | string | Repository-relative path in the reviewed tree. |
| `line_start` | integer >= 1 | First line of the issue. |
| `line_end` | integer >= `line_start` | Last line of the issue. |
| `symbol` | string or null | Enclosing function, method or type; `null` for module-level code. |
| `snippet` | string | The key line copied verbatim from the file (for security, the sink line). |

### `evidence[]`

| Field | Type | Meaning |
|-------|------|---------|
| `ref` | string | `file:line` or `file:start-end` that the role opened and read. |
| `role` | enum | `source` (where untrusted or wrong data enters), `sink` (where it causes harm), `missing-guard` (where a check should be and is not), `test` (a test that shows or misses the issue), `rule` (the quoted standard or rule), `spec` (the criterion text). |
| `note` | string | What the reference shows; `""` when obvious. |

### `repro`

| Field | Type | Meaning |
|-------|------|---------|
| `kind` | enum | `test` (failing test code), `property` (property-based test), `command` (shell command that shows the failure), `none` (no reproduction). |
| `language` | string | Language of the sketch, for example `ts` or `go`; `""` with `kind: none`. |
| `sketch` | string | The test, property or command; small enough for the test author to adapt. `""` with `kind: none`. |

### `attack` (security role)

| Field | Type | Meaning |
|-------|------|---------|
| `attacker` | string | Who controls the trigger, for example "author of a cloned repository" or "content of a retrieved document". |
| `gain` | string | What the attacker obtains. |

## Validation rules applied by the gate

These rules come from design section 8.1 and are enforced by `aidlc-gate ingest`.

1. `schema` is `aidlc-findings/v1`; every enum field holds one of the listed values.
2. Security role: every finding has `rule` matching `^CWE-\d+$` (exactly one CWE id) and an `attack` object with
   `attacker` and `gain`.
3. Functional role: `ac_verdicts` holds one entry per criterion of the bolt (every `#AC-<n>` and `#EC-<n>` reference
   listed in `vc-01-plan.md`).
4. Functional and edge-case roles: `repro` is required for findings with `severity` of `medium` or above
   (`medium`, `high`, `critical`). Write a real reproduction there; `kind: none` does not satisfy the requirement.
5. `confidence` is a number in `[0,1]`.
6. `location.file` exists in the reviewed tree, and `line_start`/`line_end` lie within the file.
7. `location.snippet` occurs at the cited lines after whitespace normalization (runs of whitespace collapsed to one
   space, trimmed). When it does not, the gate keeps the finding but sets `evidence_mismatch: true` and caps its
   confidence at 0.5, which usually keeps it out of the blocking set. Copy the line from the file you opened instead
   of retyping it.

## Conventions of this skill

These keep reports valid regardless of how strict the schema file is and keep finding ids stable.

- Write every top-level key, using `[]` for arrays that do not apply to the role.
- Write every finding key; use `null` for `rule`, `spec_ref` and `attack` when they do not apply.
- Use `file:line` (or `file:start-end`) in every `evidence[].ref` and `ac_verdicts[].evidence` entry.
- Keep `category` kebab-case and keep `category`, `location.file`, `location.symbol` and `location.snippet` unchanged
  when the same issue is reported again; the gate fingerprints these four fields, so a changed value produces a new
  finding instead of an update.
- Do not write gate-owned fields (`id`, `fingerprint`, `group`, `status`, `verification`, `baseline_state`,
  `evidence_mismatch`, `load_bearing`, `advisory`).

## How the gate uses the report

- Findings that are OPEN, `origin: introduced`, unverified and of severity `medium` or above (or that carry a repro)
  go to the refuter; high and critical security findings get three lens verdicts, others one.
- A confirmed finding is load-bearing, and keeps the loop running, when it has severity `critical` or `high` with
  confidence of at least 0.7, or category `ac-not-met`, or a quoted standards violation, or a failing repro test.
- From round 2 on, new `low` and `info` findings are recorded as advisory and not triaged, so report them in round 1
  when you see them.
- `origin: predates_change` findings are advisory and listed in the "Pre-existing" section of `review-findings.md`.
