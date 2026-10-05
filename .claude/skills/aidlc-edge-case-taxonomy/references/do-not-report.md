<!--
Adapted from: anthropics/claude-plugins-official (https://github.com/anthropics/claude-plugins-official), commit d182ca456ca09d31d139f7d3818d1d333b103cce, file plugins/code-review/commands/code-review.md (false-positive list)
License: Apache-2.0. Copyright: Anthropic (plugin author). Full license text in .claude/THIRD_PARTY_NOTICES.md.
Modified: yes. The list items are rewritten in own words and bound to the bolt scope rules of the verifier protocol: pre-existing issues are reported as predates_change instead of dropped, and story-allowed behavior, performance tuning and the security-role boundary are added.
-->

# Do-not-report list

These cases look like findings and are not findings for the edge-case role. Each costs a triage pass and a human's
attention without making the bolt more correct. Check a candidate against this list before writing it; when an item
applies, drop the candidate, and when you are unsure, report it with the doubt stated in `unknowns`.

- Issues a linter, type checker or compiler catches: unused imports and variables, missing or wrong imports, type
  errors, unreachable code flagged by the compiler, formatting. The green gate runs build, typecheck and lint, so these
  are already blocking there; repeating them adds noise.
- Pre-existing issues in code the bolt did not change. Report one only when the change makes it reachable or worse,
  and then with `origin: predates_change`, which records it for the human reviewer and never blocks the bolt.
- Intentional behavior changes: behavior that differs from the previous version because the story, plan or design
  asks for it, or that is a direct part of the change under review. A behavior change is a finding only when no
  criterion asks for it.
- Behavior the story explicitly allows: an edge case listed in the story with an expected behavior the code follows
  (for example "negative points are included in the mean"). Do not report it; cite the story line in the `coverage`
  note of the file so the reader sees it was considered.
- Pedantic nitpicks a senior engineer would not raise: naming, ordering of declarations, comment wording, a different
  but equivalent idiom, minor duplication.
- Style preferences and alternative designs the criteria do not ask for.
- Issues explicitly silenced in the code with a reason (a lint-ignore comment with justification, a documented
  exception in the standards).
- Something that looks like a bug but is handled: a guard you found further up the call chain, a validation at the
  boundary that already rejects the input. Read the guard before dropping the candidate.
- Performance tuning without a functional failure: a slower algorithm, an extra allocation, a query that could be
  batched. A timeout or resource exhaustion with a concrete trigger is a finding (boundary classes 7 and 10).
- Exploitable security issues: injection, traversal, authorization, secrets, deserialization. They belong to the
  security role (`aidlc-security-checklist`); note the location in `unknowns` when you notice one.
- Missing tests, low coverage or weak assertions on their own: the functional role and the coverage gate cover test
  quality. An edge-case finding still carries a failing test sketch as its repro.
