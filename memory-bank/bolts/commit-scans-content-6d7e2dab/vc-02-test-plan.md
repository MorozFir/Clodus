---
stage: test
bolt: commit-scans-content-6d7e2dab
created: 2026-12-10T20:42:21Z
---

# Test Plan - commit-scans (content)

## Summary

One new test file with 17 tests, one of them property-based. Hook behaviour is checked both through a real `git commit` with a temporary `pre-commit` hook (runs `dist/`, so build first) and through `runGitHook` in process (covers source). Scope and line rules are also checked directly on the exported predicates. Two stubs were created. Pass cases that the hook already accepts are always combined with a refusal assertion in the same test.

## Tests

- `integrations/specsmd/src/hook/git-hook-content.test.ts` - invisible characters: refusal with file, line and code point, scoped paths, ordinary text, out-of-scope paths (`invisible-unicode-refused#AC-1` to `#AC-3`)
- `integrations/specsmd/src/hook/git-hook-content.test.ts` - personal paths: three forms, scoped paths, value not printed, placeholders and URL paths, `memory-bank/` (`personal-path-refused#AC-1` to `#AC-3`)

## Stubs

- `integrations/specsmd/src/hook/scans/unicode.ts` - `isUnicodeScoped`, `findInvisible`; raises `NotImplementedError`
- `integrations/specsmd/src/hook/scans/personal-paths.ts` - `isPersonalPathScoped`, `hasPersonalPath`; raises `NotImplementedError`

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "invisible-unicode-refused#AC-1":
    tests:
      - "integrations/specsmd/src/hook/git-hook-content.test.ts::invisible character refusal > refuses a commit and names file, line and code point for each character class"
      - "integrations/specsmd/src/hook/git-hook-content.test.ts::invisible character refusal > refuses through the source hook only the added line in every scoped location"
      - "integrations/specsmd/src/hook/git-hook-content.test.ts::invisible character refusal > reports every listed code point and the first of two on one line"
      - "integrations/specsmd/src/hook/git-hook-content.test.ts::invisible character refusal > covers the scoped roots and every instruction file"
  "invisible-unicode-refused#AC-2":
    tests:
      - "integrations/specsmd/src/hook/git-hook-content.test.ts::ordinary text acceptance > accepts Cyrillic and other ordinary text and still refuses a hidden character"
      - "integrations/specsmd/src/hook/git-hook-content.test.ts::ordinary text acceptance > returns nothing for ordinary text and for the neighbours of the listed code points"
      - "integrations/specsmd/src/hook/git-hook-content.test.ts::ordinary text acceptance > property: text without a listed code point yields nothing"
  "invisible-unicode-refused#AC-3":
    tests:
      - "integrations/specsmd/src/hook/git-hook-content.test.ts::hidden character scope > refuses the scoped file only when the same character is also outside the scope"
      - "integrations/specsmd/src/hook/git-hook-content.test.ts::hidden character scope > leaves paths outside the scope uncovered"
  "personal-path-refused#AC-1":
    tests:
      - "integrations/specsmd/src/hook/git-hook-content.test.ts::personal path refusal > refuses a commit for each of the three forms without printing the value"
      - "integrations/specsmd/src/hook/git-hook-content.test.ts::personal path refusal > refuses through the source hook in every scoped location"
      - "integrations/specsmd/src/hook/git-hook-content.test.ts::personal path refusal > detects the home forms with every drive separator"
      - "integrations/specsmd/src/hook/git-hook-content.test.ts::personal path refusal > covers the scoped roots and every README file"
  "personal-path-refused#AC-2":
    tests:
      - "integrations/specsmd/src/hook/git-hook-content.test.ts::placeholder acceptance > accepts placeholders and URL paths"
      - "integrations/specsmd/src/hook/git-hook-content.test.ts::placeholder acceptance > accepts a commit of placeholders and refuses a following real name"
  "personal-path-refused#AC-3":
    tests:
      - "integrations/specsmd/src/hook/git-hook-content.test.ts::project memory path acceptance > leaves every path under the project memory uncovered"
      - "integrations/specsmd/src/hook/git-hook-content.test.ts::project memory path acceptance > refuses the public file only when the same path is also in the project memory"
properties:
  - { ref: "invisible-unicode-refused#AC-2", test: "integrations/specsmd/src/hook/git-hook-content.test.ts::ordinary text acceptance > property: text without a listed code point yields nothing" }
extensions: {}
```

## Properties

- `invisible-unicode-refused#AC-2`: for any text without the listed code points, `findInvisible` returns nothing - `integrations/specsmd/src/hook/git-hook-content.test.ts::ordinary text acceptance > property: text without a listed code point yields nothing`; generator: arbitrary code points, ordinary multilingual characters and neighbours of the listed code points, with the listed ones filtered out

## Manual Criteria

none

## Extensions

none
