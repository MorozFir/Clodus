<!--
Adapted from: bmad-code-org/BMAD-METHOD (https://github.com/bmad-code-org/BMAD-METHOD), commit 8f2c13dd0e0073cad84168a679e5c553b2fb30b6, file skills/bmad-code-review/review-prompts/edge-case-hunter.md (edge classes to walk per path, implicit branches, handle lifetime)
License: MIT. Copyright (c) 2025 BMad Code, LLC. Full license text in .claude/THIRD_PARTY_NOTICES.md.
Modified: yes. The edge classes are rewritten in own words, extended to the eleven classes of design 5.5, and each class is given a description, typical triggers and Go and TypeScript examples, which are original.
-->

# Boundary classes

Each class lists what to look for in the changed code, a typical trigger, and one Go and one TypeScript example of
the unhandled case. The examples show the defect, not the fix; the guard belongs in the finding (guard snippet in the
`missing-guard` evidence note, failing test in `repro`). Classes overlap: an empty batch that is retried after a
partial failure touches three of them. Report the path once, under the class that names the root cause.

## 1. Null and empty

Look for: values that can be absent (`nil`, `null`, `undefined`, missing map key, zero-length slice, array or string)
reaching code that assumes they are present: indexing the first element, dividing by a length, dereferencing a field,
taking a minimum or maximum.

Trigger: an empty list from a filter that matched nothing; a field omitted from a JSON payload; a lookup miss.

```go
func Top(scores []Score) string {
	sort.Slice(scores, func(i, j int) bool { return scores[i].Points > scores[j].Points })
	return scores[0].Player
}
```

```ts
export function mean(values: number[]): number {
  return values.reduce((a, b) => a + b, 0) / values.length;
}
```

The Go function panics on an empty slice; the TypeScript one returns `NaN`, which then travels on silently.

## 2. Off-by-one

Look for: loop bounds (`<` versus `<=`), inclusive versus exclusive ranges, slicing with computed ends, pagination
offsets, "last element" arithmetic, fence-post counts.

Trigger: a collection whose length equals the page size or the limit; a range that ends exactly on the boundary.

```go
for i := 0; i <= len(chunks); i++ {
	emit(chunks[i])
}
```

```ts
const lastPage = Math.floor(total / pageSize);
```

The Go loop reads one element past the end. Used as the zero-based index of the last page, the TypeScript expression
is one too high when `total` is an exact multiple of `pageSize` (20 items, 10 per page gives 2 instead of 1).

## 3. Overflow and underflow

Look for: arithmetic on sizes, counters, offsets and money; conversion between integer widths or between signed and
unsigned; numbers that pass through JavaScript `number` above `Number.MAX_SAFE_INTEGER`; subtraction that can go
below zero on an unsigned type.

Trigger: a file larger than 2 GiB; a 64-bit id from an external system; a negative delta on a `uint`.

```go
func remaining(limit, used uint32) uint32 {
	return limit - used
}
```

```ts
const id = JSON.parse(body).id as number;
```

When `used > limit` the Go result wraps to a huge value; an id above 2^53 loses precision when parsed as `number`.

## 4. Encoding

Look for: byte versus character length, slicing strings by byte index, case mapping and normalization of Unicode,
assumptions of UTF-8 input, byte order marks, line endings, percent- and HTML-encoding applied twice or not at all.

Trigger: a title with a multi-byte character at the cut position; a file saved with a BOM; `\r\n` line endings.

```go
func truncate(s string, n int) string {
	if len(s) <= n {
		return s
	}
	return s[:n]
}
```

```ts
const firstLine = text.split('\n')[0];
```

The Go cut can split a UTF-8 sequence and produce invalid text; the TypeScript line keeps a trailing `\r` on files
with Windows line endings.

## 5. Time zones and clocks

Look for: local time where UTC is meant, date arithmetic across daylight-saving changes, day boundaries computed in
the wrong zone, wall-clock time used for durations or ordering, timestamps parsed without a zone.

Trigger: a run at 00:30 local time on the day clocks change; a server in another zone; a clock adjusted backwards.

```go
day := time.Now().Format("2006-01-02")
```

```ts
const elapsedMs = Date.now() - startedAt;
```

The Go day depends on the server's local zone; the TypeScript duration goes negative or jumps when the wall clock is
adjusted, where a monotonic source (`performance.now()`) is meant.

## 6. Concurrency

Look for: shared state mutated from goroutines, callbacks or concurrent promises without synchronization; check-then-
act sequences on files or records; maps written concurrently; ordering assumptions between asynchronous operations.

Trigger: two requests for the same key at the same time; a second save while the first is still writing.

```go
if _, ok := cache[key]; !ok {
	cache[key] = load(key)
}
```

```ts
if (!existsSync(lockPath)) {
  writeFileSync(lockPath, String(process.pid));
}
```

The Go map is written concurrently without a lock; the TypeScript check and write race, so two processes both
believe they hold the lock.

## 7. Timeouts

Look for: network, process and lock waits without a deadline; contexts not passed down; timeouts that are set but whose
expiry is not handled; retries whose total time exceeds the caller's deadline.

Trigger: a remote endpoint that accepts the connection and never answers; a child process that waits for input.

```go
resp, err := http.Get(url)
```

```ts
const res = await fetch(url);
```

Both use clients without a deadline: a stalled peer blocks the caller indefinitely.

## 8. Partial failure

Look for: multi-step operations where a later step can fail after an earlier one has changed state: writes to several
files or stores, batch loops that stop at the first error, a rename after a write, a response sent before a commit.

Trigger: a write error on the third of five files; a process killed between two steps.

```go
for _, doc := range docs {
	if err := store.Put(doc); err != nil {
		return err
	}
}
```

```ts
await writeFile(indexPath, index);
await writeFile(manifestPath, manifest);
```

After an error the Go loop leaves some documents stored and others not, with no record of which; the TypeScript pair
leaves an index that does not match the manifest when the second write fails.

## 9. Idempotency and retries

Look for: operations that are retried (by the code, a queue, a hook or a user) but are not safe to repeat: appends,
counters, non-unique inserts, side effects such as notifications; retry loops around non-idempotent calls.

Trigger: a timeout after the server applied the request; a hook that runs twice for the same event.

```go
func Record(ev Event) error {
	return appendLine(logPath, ev.String())
}
```

```ts
await retry(() => api.post('/invoices', invoice), { attempts: 3 });
```

A repeated event appends a duplicate line; a retried post can create two invoices when the first attempt succeeded
but its response was lost.

## 10. Cleanup

Look for: files, handles, temporary directories, subscriptions, timers, child processes and locks that are not released
on every path, especially early returns and error paths; `defer` inside loops; cleanup that itself fails silently.

Trigger: an error between acquiring and releasing a resource; a long loop over many files.

```go
f, err := os.Open(path)
if err != nil {
	return err
}
data, err := io.ReadAll(f)
if err != nil {
	return err
}
f.Close()
```

```ts
const timer = setInterval(poll, 1000);
await run();
clearInterval(timer);
```

The Go file stays open when `ReadAll` fails; the TypeScript interval keeps the process alive when `run()` throws.

## 11. Handle lifetime

Look for: a handle, index, id, pointer or iterator held across a call that can invalidate it: re-fetching after a
mutation, indexes into a slice that was appended to or re-sorted, ids of records that may have been deleted, cached
objects after a reload. When the changed code re-checks something it already held, find the intervening call that
made the re-check necessary and what the code skips when the re-check fails.

Trigger: an append that reallocates the backing array; a concurrent delete between lookup and update.

```go
first := &items[0]
items = append(items, extra...)
first.Done = true
```

```ts
const node = tree.find(id);
await tree.reload();
node.title = newTitle;
```

After `append` reallocates, `first` points into the old array and the update is lost; after `reload()` the
TypeScript `node` belongs to the discarded tree.
