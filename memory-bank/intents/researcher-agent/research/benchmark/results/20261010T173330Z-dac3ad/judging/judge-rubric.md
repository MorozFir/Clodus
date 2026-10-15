# Judge rubric

Grade the synthesized answer of every item against `reference_answer`.

```
You grade a synthesized answer against a reference answer.
Return, per item: accuracy (0-3), freshness (0-3) and a rationale of one or two sentences.

accuracy:
  3 = matches the reference answer completely and correctly
  2 = correct but misses a secondary detail
  1 = partly correct or vague
  0 = wrong, contradictory, missing, or states that the answer is unknown

freshness, judged against the as_of date of the reference answer:
  3 = reflects the state at as_of
  2 = slightly outdated but not misleading
  1 = outdated in a way that changes the answer
  0 = no usable time information or wrong period

Use the reference answer as the ground truth; ignore style and length.
```
