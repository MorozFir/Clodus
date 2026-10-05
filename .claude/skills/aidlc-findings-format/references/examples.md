# Annotated examples

All examples describe one fictional bolt, `wiki-export-pages`, which adds `ExportPage` to a wiki module: it reads page
names from the repository wiki index and writes each page to an export directory. Its story `export-wiki-page` has the
criteria `export-wiki-page#AC-1` (an exported page contains the page body), `export-wiki-page#AC-2` (page names that
resolve outside the export root are rejected) and the edge case `export-wiki-page#EC-1` (an existing export file is
replaced). Commit and tree ids are placeholders, and no example contains a real credential: when a finding is about a
secret, write a placeholder such as `EXAMPLE-NOT-A-SECRET`.

Each example is preceded by a marker comment `<!-- example: <name> kind=valid|invalid schema=<schema id> -->`. Every
example marked `kind=valid` passes the validation rules of `findings-schema.md` and `verdict-schema.md`; the single
example marked `kind=invalid` fails them on purpose.

## Security report, round 1

<!-- example: security-report kind=valid schema=aidlc-findings/v1 -->
```json
{
  "schema": "aidlc-findings/v1",
  "bolt": "wiki-export-pages",
  "round": 1,
  "role": "security",
  "base_commit": "0123456789abcdef0123456789abcdef01234567",
  "reviewed_tree": "89abcdef0123456789abcdef0123456789abcdef",
  "coverage": [
    { "file": "internal/wiki/export.go", "verdict": "candidate", "note": "page name from the index reaches os.Create" },
    { "file": "internal/wiki/index.go", "verdict": "no-sink", "note": "parses the index; values are returned, not used" },
    { "file": "internal/wiki/export_test.go", "verdict": "no-sink", "note": "test file" }
  ],
  "ac_verdicts": [],
  "previous": [],
  "findings": [
    {
      "category": "path-traversal",
      "rule": "CWE-22",
      "title": "Export path built from an unvalidated page name",
      "claim": "ExportPage joins a page name taken from the repository index to the export root without rejecting '..' segments, so the write can leave the root.",
      "trigger": "wiki index entry with name \"../../.git/hooks/pre-commit\" followed by `clodus wiki export`",
      "impact": "Whoever authors a cloned repository can make a developer's export overwrite files outside the export directory, including git hooks that run later; severity would be medium if exports only ran in a sandbox.",
      "location": {
        "file": "internal/wiki/export.go",
        "line_start": 58,
        "line_end": 61,
        "symbol": "ExportPage",
        "snippet": "target := filepath.Join(root, page.Name+\".md\")"
      },
      "evidence": [
        { "ref": "internal/wiki/index.go:33", "role": "source", "note": "page names are read from .wiki/index.yaml in the repository" },
        { "ref": "internal/wiki/export.go:58", "role": "sink", "note": "filepath.Join cleans the path but keeps leading '..' segments" },
        { "ref": "internal/wiki/export.go:52", "role": "missing-guard", "note": "the only check is page.Name != \"\"" }
      ],
      "severity": "high",
      "confidence": 0.9,
      "origin": "introduced",
      "spec_ref": "export-wiki-page#AC-2",
      "repro": {
        "kind": "test",
        "language": "go",
        "sketch": "func TestExportPage_RejectsTraversal(t *testing.T) {\n\troot := t.TempDir()\n\terr := ExportPage(root, Page{Name: \"../escape\", Body: \"x\"})\n\trequire.ErrorIs(t, err, ErrInvalidPageName)\n}"
      },
      "recommendation": "Reject names whose joined path is not inside the export root and cover the rejection with a test.",
      "needs_decision": false,
      "attack": {
        "attacker": "author of a repository that the developer clones and exports",
        "gain": "write files with chosen content outside the export directory"
      }
    }
  ],
  "unknowns": [
    {
      "question": "Can the export root itself be a symbolic link to a directory outside the workspace?",
      "why_unresolved": "The root comes from user configuration that is not part of the diff."
    }
  ]
}
```

- Every changed file has a `coverage` verdict, including the test file, so a reader can see nothing was skipped.
- `rule` is exactly one CWE id and `attack` names who controls the trigger and what they gain; both are required for
  the security role.
- The source is repository content, not the developer's own input: the author of a repository and the person who
  clones it are different parties, which is what makes this exploitable.
- `confidence` is 0.9 because the path from the index to the write was traced through code that was opened; the
  symlink question that could not be traced went to `unknowns` instead of lowering the finding.
- `snippet` is the sink line copied verbatim; `impact` names the condition that would lower the severity.

## Functional report, round 1

<!-- example: functional-report kind=valid schema=aidlc-findings/v1 -->
```json
{
  "schema": "aidlc-findings/v1",
  "bolt": "wiki-export-pages",
  "round": 1,
  "role": "functional",
  "base_commit": "0123456789abcdef0123456789abcdef01234567",
  "reviewed_tree": "89abcdef0123456789abcdef0123456789abcdef",
  "coverage": [
    { "file": "internal/wiki/export.go", "verdict": "reviewed", "note": "" },
    { "file": "internal/wiki/export_test.go", "verdict": "reviewed", "note": "" }
  ],
  "ac_verdicts": [
    { "ref": "export-wiki-page#AC-1", "verdict": "compliant", "evidence": ["internal/wiki/export.go:64", "internal/wiki/export_test.go:15"] },
    { "ref": "export-wiki-page#AC-2", "verdict": "not_compliant", "evidence": ["internal/wiki/export.go:58", "internal/wiki/export_test.go:31"] },
    { "ref": "export-wiki-page#EC-1", "verdict": "needs_human_verification", "evidence": ["internal/wiki/export.go:60"] }
  ],
  "previous": [],
  "findings": [
    {
      "category": "ac-not-met",
      "rule": "export-wiki-page#AC-2",
      "title": "Names resolving outside the export root are accepted",
      "claim": "ExportPage writes \"../escape.md\" next to the export root instead of returning an error, so AC-2 is not met.",
      "trigger": "ExportPage(root, Page{Name: \"../escape\"})",
      "impact": "The rejection behavior the story requires is missing; the test for AC-2 only covers an absolute path.",
      "location": {
        "file": "internal/wiki/export.go",
        "line_start": 58,
        "line_end": 61,
        "symbol": "ExportPage",
        "snippet": "target := filepath.Join(root, page.Name+\".md\")"
      },
      "evidence": [
        { "ref": "internal/wiki/export.go:52", "role": "missing-guard", "note": "no containment check after the join" },
        { "ref": "internal/wiki/export_test.go:31", "role": "test", "note": "only \"/etc/passwd\" is tested; relative '..' names are not" }
      ],
      "severity": "high",
      "confidence": 0.95,
      "origin": "introduced",
      "spec_ref": "export-wiki-page#AC-2",
      "repro": {
        "kind": "test",
        "language": "go",
        "sketch": "func TestExportPage_RejectsRelativeEscape(t *testing.T) {\n\troot := t.TempDir()\n\terr := ExportPage(root, Page{Name: \"../escape\"})\n\trequire.ErrorIs(t, err, ErrInvalidPageName)\n\trequire.NoFileExists(t, filepath.Join(filepath.Dir(root), \"escape.md\"))\n}"
      },
      "recommendation": "Make the containment check part of ExportPage and extend the AC-2 test to relative names.",
      "needs_decision": false,
      "attack": null
    },
    {
      "category": "weak-assertion",
      "rule": null,
      "title": "AC-1 test does not observe the exported content",
      "claim": "TestExportPage_Writes asserts only that no error is returned, so an export that writes an empty file passes.",
      "trigger": "ExportPage changed to write an empty file",
      "impact": "A regression of AC-1 would go unnoticed by the suite.",
      "location": {
        "file": "internal/wiki/export_test.go",
        "line_start": 15,
        "line_end": 22,
        "symbol": "TestExportPage_Writes",
        "snippet": "require.NoError(t, ExportPage(root, page))"
      },
      "evidence": [
        { "ref": "internal/wiki/export_test.go:20", "role": "test", "note": "no read-back of the written file" },
        { "ref": "memory-bank/intents/wiki/units/wiki-core/stories/export-wiki-page.md:14", "role": "spec", "note": "AC-1: the exported file contains the page body" }
      ],
      "severity": "medium",
      "confidence": 0.9,
      "origin": "introduced",
      "spec_ref": "export-wiki-page#AC-1",
      "repro": {
        "kind": "test",
        "language": "go",
        "sketch": "got, err := os.ReadFile(filepath.Join(root, page.Name+\".md\"))\nrequire.NoError(t, err)\nrequire.Equal(t, page.Body, string(got))"
      },
      "recommendation": "Assert on the written content, not only on the absence of an error.",
      "needs_decision": false,
      "attack": null
    },
    {
      "category": "ambiguous-criterion",
      "rule": "export-wiki-page#EC-1",
      "title": "EC-1 does not say whether replacement must be atomic",
      "claim": "EC-1 can be read as 'overwrite in place' or 'replace atomically'; the code overwrites in place, so a crash leaves a truncated file.",
      "trigger": "process interrupted between os.Create and the final write of an existing export",
      "impact": "Under the atomic reading the criterion is not met; under the in-place reading it is.",
      "location": {
        "file": "internal/wiki/export.go",
        "line_start": 60,
        "line_end": 60,
        "symbol": "ExportPage",
        "snippet": "f, err := os.Create(target)"
      },
      "evidence": [
        { "ref": "internal/wiki/export.go:60", "role": "sink", "note": "os.Create truncates the existing file first" },
        { "ref": "memory-bank/intents/wiki/units/wiki-core/stories/export-wiki-page.md:22", "role": "spec", "note": "EC-1: an existing export file is replaced" }
      ],
      "severity": "low",
      "confidence": 0.8,
      "origin": "introduced",
      "spec_ref": "export-wiki-page#EC-1",
      "repro": { "kind": "none", "language": "", "sketch": "" },
      "recommendation": "Decide which reading EC-1 means; if atomic, write to a temporary file and rename.",
      "needs_decision": true,
      "attack": null
    }
  ],
  "unknowns": []
}
```

- `ac_verdicts` has one entry per criterion of the bolt, including the edge case `#EC-1`; the `not_compliant`
  verdict is paired with an `ac-not-met` finding.
- Both `medium`-or-above findings carry a real `repro`; the `low` finding may use `kind: none`.
- The ambiguous criterion is reported with `needs_decision: true` and both readings in `claim` and `impact`: the loop
  escalates it to a human instead of letting the implementer pick a reading.
- `attack` is `null` because the role is not `security`.

## Edge-case report, round 2

<!-- example: edge-case-report kind=valid schema=aidlc-findings/v1 -->
```json
{
  "schema": "aidlc-findings/v1",
  "bolt": "wiki-export-pages",
  "round": 2,
  "role": "edge-case",
  "base_commit": "0123456789abcdef0123456789abcdef01234567",
  "reviewed_tree": "fedcba9876543210fedcba9876543210fedcba98",
  "coverage": [
    { "file": "internal/wiki/export.go", "verdict": "reviewed", "note": "" },
    { "file": "internal/wiki/slug.go", "verdict": "reviewed", "note": "unchanged helper called by the new code" }
  ],
  "ac_verdicts": [],
  "previous": [
    { "id": "f-3b9c0d1e2a4f", "state": "resolved", "evidence": "internal/wiki/export.go:59" },
    { "id": "f-0a1b2c3d4e5f", "state": "still-present", "evidence": "internal/wiki/export.go:77" }
  ],
  "findings": [
    {
      "category": "silent-failure",
      "rule": "standards/coding-standards.md#error-handling",
      "title": "Flush error discarded, truncated export reported as success",
      "claim": "ExportPage ignores the error returned by w.Flush, so a failed final write returns nil and leaves a truncated file.",
      "trigger": "disk full or a closed file descriptor when the buffered writer flushes",
      "impact": "The caller reports a successful export while the file on disk is incomplete.",
      "location": {
        "file": "internal/wiki/export.go",
        "line_start": 71,
        "line_end": 71,
        "symbol": "ExportPage",
        "snippet": "_ = w.Flush()"
      },
      "evidence": [
        { "ref": "internal/wiki/export.go:71", "role": "sink", "note": "error assigned to the blank identifier" },
        { "ref": "memory-bank/standards/coding-standards.md:125", "role": "rule", "note": "errors are wrapped with context and returned" }
      ],
      "severity": "medium",
      "confidence": 0.85,
      "origin": "introduced",
      "spec_ref": "export-wiki-page#AC-1",
      "repro": {
        "kind": "test",
        "language": "go",
        "sketch": "func TestWritePage_FlushErrorReturned(t *testing.T) {\n\terr := writePage(failingWriter{failOn: \"flush\"}, Page{Body: \"x\"})\n\trequire.Error(t, err)\n}"
      },
      "recommendation": "Return the flush error wrapped with the target path.",
      "needs_decision": false,
      "attack": null
    },
    {
      "category": "unhandled-boundary",
      "rule": null,
      "title": "Over-long page name produces an error without the page name",
      "claim": "A page name longer than the file-system limit fails in os.Create, and the returned error does not say which page failed.",
      "trigger": "page name of 300 ASCII characters",
      "impact": "The user cannot tell which index entry to fix; no data is lost.",
      "location": {
        "file": "internal/wiki/export.go",
        "line_start": 62,
        "line_end": 63,
        "symbol": "ExportPage",
        "snippet": "return err"
      },
      "evidence": [
        { "ref": "internal/wiki/export.go:62", "role": "missing-guard", "note": "error returned without context" }
      ],
      "severity": "low",
      "confidence": 0.75,
      "origin": "introduced",
      "spec_ref": null,
      "repro": { "kind": "none", "language": "", "sketch": "" },
      "recommendation": "Wrap the error with the page name.",
      "needs_decision": false,
      "attack": null
    },
    {
      "category": "unicode-handling",
      "rule": null,
      "title": "Slug lower-casing breaks dotted capital I",
      "claim": "slugify lower-cases with strings.ToLower, which maps the Turkish dotted capital I to two code points and makes two page names collide.",
      "trigger": "page names \"İndex\" and \"i̇ndex\"",
      "impact": "Two pages export to the same file; the issue exists unchanged at base_commit.",
      "location": {
        "file": "internal/wiki/slug.go",
        "line_start": 12,
        "line_end": 12,
        "symbol": "slugify",
        "snippet": "s = strings.ToLower(s)"
      },
      "evidence": [
        { "ref": "internal/wiki/slug.go:12", "role": "sink", "note": "line unchanged since base_commit" }
      ],
      "severity": "info",
      "confidence": 0.6,
      "origin": "predates_change",
      "spec_ref": null,
      "repro": { "kind": "none", "language": "", "sketch": "" },
      "recommendation": "Normalize names before lower-casing, in a separate change.",
      "needs_decision": false,
      "attack": null
    }
  ],
  "unknowns": []
}
```

- Round 2 carries one `previous` entry per id of the ledger projection given in the task.
- The `low` and `info` findings were already present in round 1. New `low` and `info` findings first seen in round 2
  would be recorded as advisory without triage.
- The pre-existing issue is reported with `origin: predates_change`: it stays visible but never blocks this bolt.
- The `info` finding keeps confidence 0.6; it is reported anyway because filtering is the triage pass's job.

## Refuter verdict: refute with cited guard

<!-- example: verdict-refute kind=valid schema=aidlc-verdict/v1 -->
```json
{
  "schema": "aidlc-verdict/v1",
  "bolt": "wiki-export-pages",
  "round": 1,
  "finding": "f-5c6d7e8f9a0b",
  "lens": "independent",
  "verdict": "refute",
  "grounds": "already-handled",
  "evidence": [
    { "ref": "internal/wiki/export.go:52", "note": "empty page names return ErrInvalidPageName before the join" }
  ],
  "severity_adjustment": "none",
  "rationale": "The finding assumes an empty page name reaches filepath.Join and creates a file named .md in the export root. The check at export.go:52 returns ErrInvalidPageName for an empty name before the join. The trigger therefore never reaches line 58."
}
```

- The refutation cites the guard that was opened, not a defense assumed to exist.
- `severity_adjustment` is `none` because the verdict is not `confirm`.

## Refuter verdict: confirm with lowered severity

<!-- example: verdict-confirm kind=valid schema=aidlc-verdict/v1 -->
```json
{
  "schema": "aidlc-verdict/v1",
  "bolt": "wiki-export-pages",
  "round": 1,
  "finding": "f-3b9c0d1e2a4f",
  "lens": "impact",
  "verdict": "confirm",
  "grounds": "other",
  "evidence": [
    { "ref": "internal/wiki/export.go:58", "note": "the target always ends in .md" },
    { "ref": "internal/wiki/export.go:64", "note": "file content is the page body from the index" }
  ],
  "severity_adjustment": "lower-one",
  "rationale": "The write escapes the export root as claimed. Because every target ends in .md, overwriting a git hook needs a hook file named with that suffix, which git does not run. The harm is overwriting Markdown files elsewhere in the workspace, which is serious but not high."
}
```

- One of the three lens verdicts for a `high` security finding; the gate tallies the three.
- `confirm` cites the lines that show the impact; `lower-one` moves the severity from `high` to `medium`.

## Deliberately invalid security report

This example is wrong on purpose. Do not copy it.

<!-- example: invalid-security-report kind=invalid schema=aidlc-findings/v1 -->
```json
{
  "schema": "aidlc-findings/v1",
  "bolt": "wiki-export-pages",
  "round": 1,
  "role": "security",
  "base_commit": "0123456789abcdef0123456789abcdef01234567",
  "reviewed_tree": "89abcdef0123456789abcdef0123456789abcdef",
  "coverage": [],
  "previous": [],
  "findings": [
    {
      "category": "Path Traversal",
      "rule": "path-traversal",
      "title": "Possible path traversal",
      "claim": "Page names might contain '..'.",
      "trigger": "malicious input",
      "impact": "bad things",
      "location": { "file": "internal/wiki/export.go", "line_start": 58, "line_end": 61, "symbol": "ExportPage", "snippet": "" },
      "evidence": [],
      "severity": "severe",
      "confidence": 90,
      "origin": "introduced",
      "spec_ref": null,
      "repro": { "kind": "none", "language": "", "sketch": "" },
      "recommendation": "Validate input.",
      "needs_decision": false,
      "attack": null
    }
  ],
  "unknowns": []
}
```

Errors in this example:

- `ac_verdicts` is missing; every report writes it, as `[]` for the security role.
- `category` is not kebab-case, and `rule` is not a CWE id (`^CWE-\d+$` is required for the security role).
- `attack` is `null`; the security role names the attacker and the gain.
- `snippet` is empty and `evidence` is empty, so nothing ties the claim to code that was read.
- `severity` is not one of the five levels, and `confidence` is 90 instead of a number in `[0,1]`.
- `trigger` and `impact` are not concrete: no input, no affected party.
- `coverage` is empty although `internal/wiki/export.go` changed.
