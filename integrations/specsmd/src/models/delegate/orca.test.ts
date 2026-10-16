import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { MODEL_ID_PATTERN } from "../config/check.js";
import { ModelsInputError } from "../cli/errors.js";
import { raised } from "../cli/test-helpers.js";
import { checkLaunchValue, orcaLaunchArgs } from "./orca.js";

const PREFIX = [
  "orca",
  "orchestration",
  "worker-start",
  "--worktree",
  "current",
  "--agent",
];

function exitCodeOf(fn: () => unknown): number | null {
  try {
    fn();
  } catch (error) {
    return error instanceof ModelsInputError ? error.exitCode : -1;
  }
  return null;
}

describe("orcaLaunchArgs", () => {
  it("builds the exact worker-start array", () => {
    expect(
      orcaLaunchArgs({
        agent: "worker-a",
        model: "mira",
        clientEffort: "m",
        spec: "/repo/memory-bank/bolts/b/models/briefs/verify.implementer.md",
      }),
    ).toEqual([
      ...PREFIX,
      "worker-a",
      "--model",
      "mira",
      "--effort",
      "m",
      "--spec",
      "/repo/memory-bank/bolts/b/models/briefs/verify.implementer.md",
    ]);
  });

  it("omits --effort when the effort maps to null", () => {
    expect(
      orcaLaunchArgs({
        agent: "worker-a",
        model: "mira",
        clientEffort: null,
        spec: "/repo/brief.md",
      }),
    ).toEqual([
      ...PREFIX,
      "worker-a",
      "--model",
      "mira",
      "--spec",
      "/repo/brief.md",
    ]);
  });

  it("keeps a spec path with spaces as one argument", () => {
    const spec = "/repo/my docs/brief 'one' $HOME.md";
    const args = orcaLaunchArgs({
      agent: "worker-a",
      model: "mira",
      clientEffort: "m",
      spec,
    });
    expect(args).toHaveLength(13);
    expect(args.at(-1)).toBe(spec);
    expect(args.at(-2)).toBe("--spec");
  });

  it("keeps the spec text and the effort flag for any spec string", () => {
    const sample = orcaLaunchArgs({
      agent: "worker-a",
      model: "mira",
      clientEffort: null,
      spec: 'a "b" $c',
    });
    expect(sample).toHaveLength(11);
    expect(sample.at(-1)).toBe('a "b" $c');
    fc.assert(
      fc.property(
        fc.stringMatching(/^[a-z][a-z0-9-]{0,10}$/),
        fc.stringMatching(/^[a-z][a-z0-9._-]{0,15}$/),
        fc.option(fc.stringMatching(/^[a-z0-9]{1,6}$/), { nil: null }),
        fc.string({ minLength: 1, maxLength: 40 }),
        (agent, model, clientEffort, spec) => {
          const args = orcaLaunchArgs({ agent, model, clientEffort, spec });
          const at = args.indexOf("--spec");
          expect(args.slice(at + 1)).toEqual([spec]);
          expect(args.includes("--effort")).toBe(clientEffort !== null);
          expect(args).toHaveLength(clientEffort === null ? 11 : 13);
        },
      ),
    );
  });
});

describe("checkLaunchValue", () => {
  it("accepts ids that match the pattern and do not start with a dash", () => {
    for (const value of ["mira", "vendor-x1", "a/b:c@d.e", "m_1"]) {
      expect(
        exitCodeOf(() => {
          checkLaunchValue("model", value);
        }),
      ).toBeNull();
    }
  });

  it("rejects ids failing the pattern", () => {
    for (const value of ["bad id", "a;b", "x$y", "", "a\nb", "q'r"]) {
      const error = raised(() => {
        checkLaunchValue("model", value);
      });
      expect(error).toBeInstanceOf(ModelsInputError);
      expect((error as ModelsInputError).exitCode).toBe(5);
    }
  });

  it("rejects an id that starts with a dash and names it", () => {
    for (const value of ["--x", "-m", "--effort"]) {
      const error = raised(() => {
        checkLaunchValue("model", value);
      });
      expect(error).toBeInstanceOf(ModelsInputError);
      expect((error as ModelsInputError).exitCode).toBe(5);
      expect((error as ModelsInputError).message).toContain(value);
    }
  });

  it("applies the same check to an agent and to an effort", () => {
    expect(
      exitCodeOf(() => {
        checkLaunchValue("agent", "--bad");
      }),
    ).toBe(5);
    expect(
      exitCodeOf(() => {
        checkLaunchValue("effort", "-x");
      }),
    ).toBe(5);
    expect(
      exitCodeOf(() => {
        checkLaunchValue("agent", "bad agent");
      }),
    ).toBe(5);
  });

  it("exits 5 for any value failing the pattern or starting with a dash", () => {
    expect(
      exitCodeOf(() => {
        checkLaunchValue("model", "--x");
      }),
    ).toBe(5);
    fc.assert(
      fc.property(
        fc.oneof(
          fc
            .string({ maxLength: 20 })
            .filter((value) => !MODEL_ID_PATTERN.test(value)),
          fc.stringMatching(/^-[A-Za-z0-9._:/@-]{0,12}$/),
        ),
        (value) => {
          expect(
            exitCodeOf(() => {
              checkLaunchValue("model", value);
            }),
          ).toBe(5);
        },
      ),
    );
  });
});
