# Property templates

A property states what holds for every input of a kind, where an example test states what holds for one input. When
a criterion or the code expresses an invariant, a property-based test finds the boundary the examples missed and
shrinks it to a minimal counterexample, which is the best possible repro for a finding. Propose a property as
`repro.kind: property` when the defect breaks one of the shapes below; otherwise a failing example test is enough.

Each template is written in the form "For any ..., ... SHALL ...": the generator domain, then the precondition, then
the required behavior. Fill in the domain from the criterion, not from the implementation, so the property checks what
was asked for. The Go sketches use the standard library `testing/quick`; the TypeScript sketches use `vitest` with a
small seeded generator, so they run without extra dependencies (with `fast-check` installed, `fc.assert(fc.property(...))`
replaces the loop).

## Round-trip

Template: For any value `x` in the domain of `encode`, `decode(encode(x))` SHALL equal `x`.

Use for: serializers, parsers with printers, escaping and unescaping, compression, slug or id mappings that claim to
be reversible.

```go
func TestCodec_RoundTrip(t *testing.T) {
	f := func(p Page) bool {
		got, err := Decode(Encode(p))
		return err == nil && reflect.DeepEqual(got, p)
	}
	require.NoError(t, quick.Check(f, nil))
}
```

```ts
test('decode(encode(x)) returns x', () => {
  for (const page of samplePages(200, 42)) {
    expect(decode(encode(page))).toEqual(page);
  }
});
```

## Idempotence

Template: For any input `x`, applying `f` twice SHALL give the same result as applying it once: `f(f(x)) = f(x)`.

Use for: normalization, formatting, deduplication, cleanup and migration steps, "ensure" operations, retried writes
(with state compared instead of return values).

```go
func TestNormalize_Idempotent(t *testing.T) {
	f := func(s string) bool { return Normalize(Normalize(s)) == Normalize(s) }
	require.NoError(t, quick.Check(f, nil))
}
```

```ts
test('normalize is idempotent', () => {
  for (const s of sampleStrings(500, 7)) {
    expect(normalize(normalize(s))).toBe(normalize(s));
  }
});
```

## Invariant

Template: For any input `x` satisfying the precondition, the result of `f(x)` SHALL satisfy the stated condition
(length preserved, sorted order, no duplicates, sum unchanged, never starts with a separator, ...).

Use for: criteria phrased as "always" or "never", structural guarantees of a data type, conservation laws.

```go
func TestSplit_PreservesContent(t *testing.T) {
	f := func(doc string, size uint8) bool {
		chunks := Split(doc, int(size)+1)
		return strings.Join(chunks, "") == doc
	}
	require.NoError(t, quick.Check(f, nil))
}
```

```ts
test('slug never starts or ends with a hyphen', () => {
  for (const title of sampleStrings(500, 3).filter(hasLetterOrDigit)) {
    expect(slugify(title)).not.toMatch(/^-|-$/);
  }
});
```

## Monotonicity

Template: For any inputs `x` and `y` with `x <= y`, `f(x)` SHALL be `<= f(y)` (or SHALL be a subset of, or SHALL not
rank lower than, for the ordering the criterion names).

Use for: scoring and ranking, pricing and limits, time and version comparisons, filters where a looser query must not
return fewer results.

```go
func TestFee_Monotonic(t *testing.T) {
	f := func(a, b uint32) bool {
		if a > b {
			a, b = b, a
		}
		return Fee(int64(a)) <= Fee(int64(b))
	}
	require.NoError(t, quick.Check(f, nil))
}
```

```ts
test('a looser filter never returns fewer results', () => {
  for (const [strict, loose] of sampleFilterPairs(200, 11)) {
    expect(search(loose).length).toBeGreaterThanOrEqual(search(strict).length);
  }
});
```

## Bounds

Template: For any input `x`, the result of `f(x)` SHALL lie within the stated bounds (length at most `n`, value in
`[min, max]`, count not above the input count), including at the boundary values themselves.

Use for: truncation, pagination, clamping, rate limits, resource caps, sizes of generated output.

```go
func TestTruncate_Bounded(t *testing.T) {
	f := func(s string, n uint8) bool {
		out := Truncate(s, int(n))
		return utf8.RuneCountInString(out) <= int(n) && utf8.ValidString(out)
	}
	require.NoError(t, quick.Check(f, nil))
}
```

```ts
test('slug length stays within 40 characters', () => {
  for (const title of sampleStrings(500, 5)) {
    expect(slugify(title).length).toBeLessThanOrEqual(40);
  }
});
```

## Writing the property into a finding

- Put the property in `repro.sketch` with `repro.kind: property` and `repro.language` set; name the generator domain
  and any precondition so the test author can adapt it to the project's test conventions.
- State the counterexample you expect in `trigger` (for example, a 41-character title made of one word), so the
  finding stands even before the property is run.
- When the property needs a generator the project does not have, keep the sketch with a small explicit list of
  boundary inputs instead; a short table of values is still better than one example.
