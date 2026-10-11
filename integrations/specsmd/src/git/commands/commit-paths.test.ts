// EN: Tests of the stage paths and pathspecs of `aidlc-git commit` (commit-stage-artifacts EC-5, EC-6): pure functions.
// RU: Тесты путей стадии и pathspec команды `aidlc-git commit` (commit-stage-artifacts EC-5, EC-6): чистые функции.
import { describe, expect, it } from "vitest";
import { RefusalError } from "../errors.js";
import { stagePaths, toPathspec } from "./commit-paths.js";

const INTENT = "git-workflow-87d7fac1";
const BOLT = "git-cli-commits-87d7fac1";
const OWNED = [
  "integrations/specsmd/src/git/messages/**",
  "integrations/specsmd/src/git/cli.ts",
];

describe("stagePaths", () => {
  it("commit-stage-artifacts EC-6 a construction stage has the bolt directory, the owned_paths and the unit directory", () => {
    expect(
      stagePaths({
        kind: "bolt",
        intent: INTENT,
        unit: "git-cli",
        bolt: BOLT,
        stage: "implement",
        ownedPaths: OWNED,
      }),
    ).toEqual([
      `memory-bank/bolts/${BOLT}`,
      ...OWNED,
      `memory-bank/intents/${INTENT}/units/git-cli`,
    ]);
  });

  it("commit-stage-artifacts EC-6 the stage complete adds the requirements.md of the intent", () => {
    expect(
      stagePaths({
        kind: "bolt",
        intent: INTENT,
        unit: "git-cli",
        bolt: BOLT,
        stage: "complete",
        ownedPaths: OWNED,
      }),
    ).toEqual([
      `memory-bank/bolts/${BOLT}`,
      ...OWNED,
      `memory-bank/intents/${INTENT}/units/git-cli`,
      `memory-bank/intents/${INTENT}/requirements.md`,
    ]);
  });

  it("commit-stage-artifacts EC-6 a bolt without owned_paths has the bolt directory and the unit directory", () => {
    expect(
      stagePaths({
        kind: "bolt",
        intent: INTENT,
        unit: "git-cli",
        bolt: BOLT,
        stage: "plan",
        ownedPaths: [],
      }),
    ).toEqual([
      `memory-bank/bolts/${BOLT}`,
      `memory-bank/intents/${INTENT}/units/git-cli`,
    ]);
  });

  it.each([
    { label: "inception", stage: "inception" },
    { label: "operations", stage: "operations" },
  ])(
    "commit-stage-artifacts EC-6 the $label stage has the directory of the intent",
    ({ stage }) => {
      expect(
        stagePaths({
          kind: "stage",
          intent: INTENT,
          stage,
          ownedPaths: [],
        }),
      ).toEqual([`memory-bank/intents/${INTENT}`]);
    },
  );
});

describe("toPathspec", () => {
  it.each([
    { label: "a file", entry: "src/a.ts", expected: ":(top,glob)src/a.ts" },
    {
      label: "a glob",
      entry: "integrations/specsmd/src/git/messages/**",
      expected: ":(top,glob)integrations/specsmd/src/git/messages/**",
    },
    {
      label: "a directory",
      entry: "memory-bank/bolts/x",
      expected: ":(top,glob)memory-bank/bolts/x",
    },
    {
      label: "a name with two dots inside a segment",
      entry: "docs/a..b.md",
      expected: ":(top,glob)docs/a..b.md",
    },
  ])(
    "commit-stage-artifacts EC-5 $label becomes a top-relative glob pathspec",
    ({ entry, expected }) => {
      expect(toPathspec(entry)).toBe(expected);
    },
  );

  it.each([
    { label: "an absolute path", entry: "/etc/passwd" },
    { label: "a parent segment in the middle", entry: "src/../secrets/key" },
    { label: "a leading parent segment", entry: "../outside.txt" },
    { label: "a trailing parent segment", entry: "src/.." },
    { label: "a leading colon", entry: ":(exclude)src" },
    { label: "a leading dash", entry: "--force" },
    { label: "a NUL character", entry: "src/a\0b.ts" },
  ])(
    "commit-stage-artifacts EC-5 $label is refused with exit 3 naming the entry",
    ({ entry }) => {
      let thrown: unknown;
      try {
        toPathspec(entry);
      } catch (error) {
        thrown = error;
      }
      expect(thrown).toBeInstanceOf(RefusalError);
      expect((thrown as RefusalError).exitCode).toBe(3);
      expect((thrown as RefusalError).message).toContain(
        entry.split("\0")[0] ?? "",
      );
    },
  );
});
