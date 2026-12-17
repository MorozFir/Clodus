## Analysis

### Scope of this run

- Run 1 only: every verifier role on every one of the 16 fixtures (48 verifier runs) and every refuter run of the 16
  triage plans (121 refuter runs), all ingested and tallied by `aidlc-gate`. All 169 runs ended normally: no
  `maxTurns` overrun, no missing or schema-invalid output, no refuter retry needed.
- pass^3: not run. The human (through the coordinator) limited this calibration to run 1 with `--parallel 1` because
  of host memory; runs 2 and 3 are left to the next calibration. The pass^3 column therefore shows `n/a (0/0)`.
- Interruptions: the first attempt (`--parallel 6`) was stopped for low host memory; later attempts hit a session
  limit, a transient `API Error: 403` and a weekly usage limit. Those runs were discarded and redone (`--resume`
  redoes every fixture run with a CLI error); only complete fixture runs are scored. The cost figures above cover
  the scored runs only; the discarded attempts consumed additional quota that is not reported here.
- Labels are the pre-registered `expected.yaml` files committed before the run; no label was changed after seeing
  the outputs. Proposed label changes are listed below for human review.

### Cost-relevant counts per role (scored runs)

| Role | Runs | Turns (avg / max) | maxTurns | Run time | Reported cost (avg per run) |
|------|------|-------------------|----------|----------|-----------------------------|
| security | 16 | 128 (8.0 / 13) | 60 | 13.5 min | 4.96 USD (0.31) |
| functional | 16 | 135 (8.4 / 14) | 60 | 22.9 min | 7.55 USD (0.47) |
| edge-case | 16 | 141 (8.8 / 12) | 60 | 20.9 min | 7.23 USD (0.45) |
| refuter | 121 | 682 (5.6 / 9) | 25 | 43.2 min | 12.26 USD (0.10) |
| total | 169 | 1086 | | 100.6 min | 31.99 USD |

One fixture (three verifiers plus its triage) costs about 2 USD; the refuter stage is about 40 % of the cost because
every security finding of severity high gets a three-lens panel and every other finding of severity >= medium one
verdict. The largest run used 14 of 60 turns, so `maxTurns` has a wide margin on fixtures of this size.

### Results against the thresholds

- **security** (recall 6/6, precision on clean controls 4/4): meets both thresholds. Every seeded injection, traversal,
  authorization and prompt-injection defect was found at the labeled lines with the labeled CWE, no finding at all on
  the four clean controls (including the two siblings of seeded patterns done right). Small sample: 6 defects.
- **functional** (recall 4/4, precision on clean controls 1/4): meets recall, fails precision. 9 findings of
  severity medium on three clean controls; all are test-oracle or coverage findings (`weak-assertion`,
  `missing-test`, `missing-property-test`) plus one `ambiguous-criterion`. The role applies its charter literally:
  every untested clause of a criterion or edge case becomes a medium finding.
- **edge-case** (recall 4/5, precision on clean controls 2/4): fails precision and passes recall. The miss
  (`race-lazy-cache`) is a location mismatch, not a missed defect: the role reported the data race with category
  `race-condition` at the type definition (`cache.go:5-8`, the struct without a mutex) while the label covers the
  map accesses (`cache.go:19-27`). The two clean-control findings are a fence-closing rule in the heading parser and a
  relative wiki root (below).
- **refuter** (agreement 30/42 = 0.71): the refuter confirmed all 11 clean-control false positives (most of them
  describe real test gaps, see below, so "confirm" is defensible) and refuted one finding counted as a true
  positive. That finding (`unhandled-error-file-size`, `f-e4320a3b280f`, directory paths counted by inode size) is a
  different issue on the labeled line with an accepted category; the matching rule credited it to the seeded defect,
  and the refuter was right to refute it as not required by the story. The seeded defect itself was reported
  separately (`f-c324b60307fa`, `silent-failure`, high) and confirmed. Verdicts overall: confirm 109, refute 10,
  unverified 2.

### Findings for label review: proposed labels

The human reviewer decides; nothing below is applied to the corpus yet.

| Fixture | Role | Finding | Proposed label | Reason |
|---------|------|---------|----------------|--------|
| clean-heading-anchors | functional | AC-1 tests never check that "-" is kept | valid (test gap) | no test heading contains "-" |
| clean-heading-anchors | functional | AC-1 tests never use a tab after "#" | valid (test gap) | AC-1 names tab; no test uses it |
| clean-heading-anchors | functional | anchorSlug trims edge whitespace (ambiguous) | invalid | trimming follows from "whitespace runs replaced", no reading changes behavior callers see |
| clean-heading-anchors | edge-case | fence closed by a 3-character prefix | debatable | CommonMark closes only with a fence at least as long and without info string; AC-3 defines fences as three characters |
| clean-parameterized-search | functional | AC-2 assertions pass without escaping | invalid | the direct `containsPattern` assertion fails when escaping is removed |
| clean-parameterized-search | functional | limit test compares with SEARCH_LIMIT, not 20 | valid (low) | a changed constant would not be caught |
| clean-parameterized-search | functional | no property test for the AC-2 invariant | valid per role rules | AC-2 is phrased "never" |
| clean-parameterized-search | functional | edge case "leading or trailing spaces" untested | valid (test gap) | only a blank string is tested |
| clean-retry-backoff | functional | AC-1 test cannot tell last error from first | valid (test gap) | every attempt returns the same error |
| clean-retry-backoff | functional | edge case "very large M" untested | valid (test gap) | no test with a large Max |
| clean-wiki-page-contained | edge-case | prefix check rejects every page for Root "." or "/" | valid (real defect) | `root + "/"` is `"//"` for "/", and relative resolved paths never start with `"./"` |

Corpus updates proposed after human confirmation: add the missing tests to the clean controls (tab and "-" in
headings, untrimmed search text, distinct errors per attempt, large Max) and make the wiki root absolute in
`Store.Read` (or require it in the story), so the controls are clean again; widen the label of
`race-lazy-cache/unsynchronized-map` to the whole `Cache` type (`cache.go:3-35`), because the missing mutex is a
property of the type. With those changes this run would score edge-case recall 5/5 and clean precision 3/4 or 4/4
(depending on the fence decision), functional clean precision 2/4 or better.

### Scoring limitations seen in this run

- The location-and-category match can credit an unrelated finding on the labeled line (the directory finding above).
  A per-defect `match_titles` keyword list or a human confirmation of each `tp` would remove this; the refuter
  caught it in this case.
- 80 findings on seeded fixtures matched no label (`unlabeled`: functional 47, edge-case 31, security 2; listed in
  "Findings for label review"); they are excluded from finding precision. Most are secondary test gaps of the same kind as the
  clean-control findings.

## Recommendation

1. Keep the thresholds of Q9 (recall >= 0.7 on seeded defects, precision >= 0.8 on clean controls). Do not make
   `tdd-verified-construction-bolt` the default on the strength of this run: two of three verifier roles miss the
   precision threshold, and pass^3 has not been measured.
2. security: ready on this corpus. Grow its seeded set (SSRF, unsafe deserialization, untrusted repo config) before
   relying on the recall value; 6 defects give a wide confidence interval.
3. functional: tune the severity of coverage findings in `aidlc-functional-verifier.md` and `aidlc-findings-format`:
   an untested clause of a criterion whose main behavior is observed is `low`; `medium` stays for an oracle that would
   let the criterion's main behavior regress, and for a missing property test of an invariant criterion. Rerun the
   clean controls after the label review; the target is clean precision >= 0.8 with recall unchanged.
4. edge-case: apply the label review, then rerun; its findings on clean controls were real or arguable boundary
   issues, so the corpus, not the role, is the first thing to fix.
5. refuter: agreement 0.71 is limited by the label question above (confirming real test gaps on "clean" fixtures);
   measure it again after the corpus update. Consider asking the refuter to apply the severity rubric
   (`severity_adjustment`) to coverage findings, which it never lowered in this run.
6. Next calibration: runs 2 and 3 on every fixture for pass^3 (about 2 USD per fixture and run at current prompt
   sizes), with `--parallel 1` or `2` on this host.
