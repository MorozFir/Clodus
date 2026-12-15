# Filesystem failure evidence

Finding: `f-aaf531fd610b`; mandatory blocking follow-up, not selected for fix pass 1.
Baseline: `937bd2be`, with production `topic-suite.ts` unchanged.

On 2026-11-07 two isolated Vitest fault-injection tests were run from the bolt worktree:

```text
npx vitest run integrations/specsmd/src/git/suite/topic-suite.test.ts -t 'filesystem evidence'
Tests: 2 failed, 8 filtered out; exit 1; duration 1.90s.
```

The temporary diagnostic tests were removed after capturing these results. They are not linked in traceability,
are not in the next test lock, and do not change the finding status. The selected absolute-root repros remain.

## Cleanup masks the primary failure

Trigger: `vi.doMock("node:fs/promises", ...)` preserves actual exports but replaces `rm` with
`vi.fn().mockRejectedValue(Object.assign(new Error("cleanup busy"), { code: "EBUSY" }))`.
After `vi.resetModules()`, dynamically import `suiteCommandsAt`, supply a successful GitRun double returning
`memory-bank/git.yaml` for `ls-tree` and malformed YAML `suite: [` for `cat-file`, and call it with commit
`evidence-tip`. Expect the rejection to contain `invalid YAML`.

Observed assertion failure:

```text
filesystem evidence > retains configuration failure when cleanup fails
AssertionError: expected [Function] to throw error including 'invalid YAML' but got 'cleanup busy'
Expected: "invalid YAML"
Received: "cleanup busy"
```

## Temporary directory failure loses configuration context

Trigger: the same import isolation, with `mkdtemp` replaced by
`vi.fn().mockRejectedValue(Object.assign(new Error("permission denied"), { code: "EACCES" }))`.
Supply committed YAML `{}` and commit `evidence-tip`; expect the error to identify `memory-bank/git.yaml`.

Observed assertion failure:

```text
filesystem evidence > wraps temporary directory failures with configuration context
AssertionError: expected [Function] to throw error including 'memory-bank/git.yaml' but got 'permission denied'
Expected: "memory-bank/git.yaml"
Received: "permission denied"
```

Both errors violate `memory-bank/standards/coding-standards.md:123-126`, which requires typed errors with cause
and contextual wrapping. Follow-up acceptance should preserve the primary parse/read error despite cleanup failure,
and identify the operation, committed configuration and cause for filesystem failures; removing temporary extraction
may eliminate these particular failure sites, but the gate does not automatically mark this unselected finding fixed.

## Execution provenance

The executor drafted the two selected absolute-root tests; a separate Codex `aidlc-test-author` context independently
reviewed and finalized them, added six preserved-contract cases and ran the isolated filesystem evidence above.
The current runtime identifies itself as GPT-6 through Codex; the exact served model identifier and effort are not
exposed to this role, so no more precise usage claim is made. Migration authority is
`/home/morozfir/.codex/handoffs/clodus-2026-11-07/MIGRATION-DECISION.md`; historical model assignments remain unchanged.
