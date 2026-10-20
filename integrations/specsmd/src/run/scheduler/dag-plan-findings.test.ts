// EN: A `bolt.md` with a broken frontmatter in the bolts directory is refused with exit 3 naming the bolt instead of
// EN: being skipped (finding f-c8bb75cdbbe3).
// RU: `bolt.md` с поврежденным frontmatter в каталоге болтов отклоняется с кодом 3 с именем болта, а не пропускается
// RU: (замечание f-c8bb75cdbbe3).
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import {
  A,
  boltPath,
  C,
  errorOf,
  fakePorts,
  hasResult,
  INTENT,
  makeIntentRoot,
  run,
  UNIT,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

// EN: A of the intent has an unclosed flow list in `owned_paths`; C requires A.
// RU: У A интента незакрытый поточный список в `owned_paths`; C требует A.
function brokenRoot(): string {
  return makeIntentRoot(
    { [A]: {}, [C]: { requires: [A] } },
    {
      [boltPath(A)]: [
        "---",
        `id: ${A}`,
        `unit: ${UNIT}`,
        `intent: ${INTENT}`,
        "status: planned",
        "owned_paths: [src/a/**",
        "---",
        "",
      ].join("\n"),
    },
  );
}

const runOn = (root: string, command: string) =>
  run(root, [command, "--intent", INTENT, "--json"], fakePorts().ports);

describe("unreadable bolt.md of the intent", () => {
  it("f-c8bb75cdbbe3 bolt-dag-plan#AC-5 plan refuses a malformed bolt.md with exit 3 naming the bolt", async () => {
    const root = brokenRoot();

    const result = await runOn(root, "plan");

    expect(errorOf(result, 3).message).toContain(A);
    expect(hasResult(result)).toBe(false);
  });

  it("f-c8bb75cdbbe3 bolt-dag-plan#AC-5 next refuses a malformed bolt.md with exit 3 naming the bolt", async () => {
    const root = brokenRoot();

    const result = await runOn(root, "next");

    expect(errorOf(result, 3).message).toContain(A);
    expect(hasResult(result)).toBe(false);
  });
});
