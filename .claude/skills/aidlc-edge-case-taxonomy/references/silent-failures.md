<!--
Adapted from: anthropics/claude-plugins-official (https://github.com/anthropics/claude-plugins-official), commit d182ca456ca09d31d139f7d3818d1d333b103cce, file plugins/pr-review-toolkit/agents/silent-failure-hunter.md (patterns that hide errors, hidden error types per handler, fallback tied to the spec)
License: Apache-2.0. Copyright: Anthropic (plugin author). Full license text in .claude/THIRD_PARTY_NOTICES.md.
Modified: yes. The checklist is rewritten in own words, product-specific logging and tracking conventions are replaced by the project error-handling rules, and the Go and TypeScript examples are original.
-->

# Silent-failure patterns

A silent failure is an error that happens and leaves no trace the caller can act on: the function returns success, a
default or a partial result, and the problem surfaces later, somewhere else, without its cause. These are the most
expensive defects to debug, so each pattern below asks for the same two things in a finding: the concrete trigger
that produces the error, and the hidden error types — the specific errors, beyond the one the author had in mind,
that the handler also masks.

## How to use this list

- Find every error-handling site in the changed code: `if err != nil` blocks, ignored return values, `catch` blocks,
  promise `.catch`, error callbacks, optional chaining and nullish fallbacks, default values, retry loops.
- For each site, name what errors can reach it. A handler written for "file not found" that also catches "permission
  denied" and "disk full" hides the last two; list them in the finding.
- Ask whether the fallback behavior is required by the story or the design. A fallback the criteria ask for is
  behavior, not a finding; cite the criterion. A fallback nobody asked for hides a failure.

## Project rules these patterns break

From `memory-bank/standards/coding-standards.md`, "Error Handling": errors are returned with context
(`fmt.Errorf("index document %s: %w", id, err)` in Go, typed `Error` classes with `cause` in TypeScript); handle or
return, never both log and return; TypeScript uses `try/catch` only at boundaries; no `panic` except impossible
invariants at startup. Quote the rule line in a `rule` evidence entry when a finding relies on it.

## 1. Empty or swallowing catch

An error is caught and dropped: an empty `catch`, an `if err != nil {}` that continues, an error assigned to `_`.

Hidden errors: every error the call can return, not only the expected one — for a file write, also permission
denied, disk full, closed descriptor, interrupted system call.

```go
_ = os.WriteFile(path, data, 0o644)
```

```ts
try {
  await rm(tmpDir, { recursive: true });
} catch {}
```

## 2. Log and continue

An error is logged and execution continues as if it succeeded, so the caller receives success. This also breaks the
handle-or-return rule when the error is logged and returned.

Hidden errors: failures of the step whose output the next step consumes; the next step then fails with an unrelated
message or processes incomplete data.

```go
if err := idx.Add(doc); err != nil {
	log.Warn("add document", slog.Any("err", err))
}
return nil
```

```ts
const parsed = parse(raw).catch((err) => {
  logger.warn(`parse failed: ${err}`);
});
```

## 3. Default value on error

The error path returns a zero value, empty collection, `null` or a constant that is indistinguishable from a real
result.

Hidden errors: I/O and parse errors become "no data", so an unreadable configuration looks like an empty one and a
failed query looks like zero matches.

```go
func loadLimits(path string) Limits {
	b, err := os.ReadFile(path)
	if err != nil {
		return Limits{}
	}
	var l Limits
	_ = yaml.Unmarshal(b, &l)
	return l
}
```

```ts
function readConfig(path: string): Config {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return {};
  }
}
```

## 4. Optional chaining and nullish fallbacks

`?.` skips an operation when a value is missing and `??` or `||` substitutes a default, so a missing value that
should be an error is never reported.

Hidden errors: a misspelled key, a renamed field in a payload, a failed lookup; `||` also replaces the valid values
`0`, `""` and `false`.

```go
name := cfg.Get("name")
if name == "" {
	name = "default"
}
```

```ts
const limit = options?.limits?.maxFiles ?? 100;
user.profile?.save();
```

## 5. Unjustified fallback

When the primary path fails, the code switches to another source, mode or implementation without the caller knowing:
a cache instead of the store, a stub instead of the real client, a slower algorithm, a broader query.

Hidden errors: the failure of the primary path itself (outage, misconfiguration, expired credentials); the fallback
then serves stale or wrong data. A fallback to a mock or fake outside test code is always a finding.

```go
emb, err := provider.Embed(ctx, text)
if err != nil {
	emb = zeroVector(dim)
}
```

```ts
const client = process.env.API_URL ? new HttpClient(process.env.API_URL) : new FakeClient();
```

## 6. Retry exhaustion

A retry loop gives up after its attempts and returns success, the last partial result, or a generic error that
drops the causes.

Hidden errors: the error of every attempt; non-retryable errors (validation, authorization) retried as if transient.

```go
for i := 0; i < 3; i++ {
	if err = send(msg); err == nil {
		break
	}
}
return nil
```

```ts
for (let attempt = 0; attempt < 3; attempt++) {
  try {
    return await upload(file);
  } catch {
    await sleep(500);
  }
}
```

## 7. Broad catch

A handler catches a wide class of errors for a narrow purpose: `catch (e)` around a large block, `recover()` in a
general helper, `errors.Is(err, ErrX) || true`.

Hidden errors: programming errors (`TypeError`, nil dereference, index out of range) that should crash a test and
instead become a handled case.

```go
defer func() {
	if r := recover(); r != nil {
		result = nil
	}
}()
```

```ts
try {
  const doc = JSON.parse(raw);
  return render(doc.body.sections);
} catch {
  return renderEmpty();
}
```

## 8. Error without context

The error is returned, but without the operation or the value that failed, so the caller cannot tell which of many
inputs caused it. This is a low-severity finding on its own and raises the severity of the patterns above when the
lost context is the only clue.

Hidden errors: none are dropped, but the identity of the failing input is.

```go
if err != nil {
	return err
}
```

```ts
throw new Error('invalid input');
```
