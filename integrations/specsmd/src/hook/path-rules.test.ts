import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../shared/test-helpers.js";
import { PHASES } from "../gate/loop/types.js";
import { checkWritePath, testsGuarded, type Caller } from "./path-rules.js";
import { BOLT, tempRoot, V, view } from "./test-helpers.js";

afterEach(cleanupTempDirs);

const MAIN: Caller = { agentId: undefined, role: null };
const sub = (role: Caller["role"], agentId = "a-1"): Caller => ({
  agentId,
  role,
});

const MANAGED = [
  `${V}/state.json`,
  `${V}/findings.json`,
  `${V}/test-lock.json`,
  `${V}/conflicts.json`,
  `${V}/gates/red-1-1.json`,
  `${V}/gates/green-2-1.json`,
  `${V}/.lock`,
  `${V}/round-1/security.json`,
  V,
];

function denied(result: ReturnType<typeof checkWritePath>): string {
  if (result.kind !== "deny") {
    throw new Error("expected a deny decision");
  }
  return result.reason;
}

describe("managed verification files (AC-4)", () => {
  it.each(PHASES)(
    "denies every managed path in phase %s for the main session",
    (phase) => {
      const v = view(tempRoot(), { phase });
      for (const path of MANAGED) {
        expect(denied(checkWritePath(v, path, MAIN)), path).toContain(
          "managed by aidlc-gate",
        );
      }
    },
  );

  it("does not treat a similarly named sibling as managed", () => {
    const v = view(tempRoot(), { phase: "implementing" });
    expect(
      checkWritePath(v, `memory-bank/bolts/${BOLT}/verification.md`, MAIN).kind,
    ).toBe("allow");
    expect(
      checkWritePath(
        v,
        `memory-bank/bolts/${BOLT}/verification-notes/a.md`,
        MAIN,
      ).kind,
    ).toBe("allow");
  });

  it("guards only the verification directory of its own bolt", () => {
    const v = view(tempRoot(), { phase: "implementing" });
    expect(
      checkWritePath(
        v,
        "memory-bank/bolts/other-bolt/verification/state.json",
        MAIN,
      ).kind,
    ).toBe("allow");
  });

  it("denies managed paths to worker roles and unknown callers as well", () => {
    const v = view(tempRoot(), { phase: "implementing" });
    expect(checkWritePath(v, `${V}/state.json`, sub(null)).kind).toBe("deny");
  });
});

describe("round outputs of read-only roles (AC-5)", () => {
  it.each([
    ["security", "round-2/security.json"],
    ["functional", "round-2/functional.json"],
    ["edge-case", "round-2/edge-case.json"],
  ] as const)("%s may write its own report in verifying", (role, file) => {
    const v = view(tempRoot(), { phase: "verifying", round: 2 });
    expect(checkWritePath(v, `${V}/${file}`, sub(role)).kind).toBe("allow");
  });

  it("denies the report of another role", () => {
    const v = view(tempRoot(), { phase: "verifying", round: 1 });
    expect(
      denied(
        checkWritePath(v, `${V}/round-1/functional.json`, sub("security")),
      ),
    ).toMatch(/security/);
  });

  it("denies the report of another round", () => {
    const v = view(tempRoot(), { phase: "verifying", round: 2 });
    expect(
      checkWritePath(v, `${V}/round-1/security.json`, sub("security")).kind,
    ).toBe("deny");
    expect(
      checkWritePath(v, `${V}/round-3/security.json`, sub("security")).kind,
    ).toBe("deny");
  });

  it.each(PHASES.filter((phase) => phase !== "verifying"))(
    "denies a verifier report outside verifying (phase %s)",
    (phase) => {
      const v = view(tempRoot(), { phase, round: 1 });
      expect(
        checkWritePath(v, `${V}/round-1/security.json`, sub("security")).kind,
      ).toBe("deny");
    },
  );

  it("denies any other path to a verifier, whatever the phase", () => {
    for (const phase of [
      "verifying",
      "implementing",
      "test-authoring",
    ] as const) {
      const v = view(tempRoot(), { phase, round: 1 });
      for (const path of [
        "src/x.ts",
        "src/x.test.ts",
        "docs/readme.md",
        `memory-bank/bolts/${BOLT}/vc-03-implementation-notes.md`,
      ]) {
        expect(
          denied(checkWritePath(v, path, sub("functional"))),
          `${phase} ${path}`,
        ).toMatch(/own output/);
      }
    }
  });

  it("allows the registered output of the calling run", () => {
    const output = `${V}/round-1/security.json`;
    const v = view(tempRoot(), {
      phase: "verifying",
      round: 1,
      pending: {
        "a-7": {
          role: "security",
          round: 1,
          output,
          hook_blocks: 0,
          status: "pending",
        },
      },
    });
    expect(checkWritePath(v, output, sub("security", "a-7")).kind).toBe(
      "allow",
    );
    expect(checkWritePath(v, output, sub("functional", "a-7")).kind).toBe(
      "deny",
    );
  });

  it("lets the refuter write a verdict of the current round in triaging", () => {
    const v = view(tempRoot(), { phase: "triaging", round: 1 });
    for (const lens of ["independent", "reachability", "impact", "defenses"]) {
      expect(
        checkWritePath(
          v,
          `${V}/round-1/triage/f-0123456789ab.${lens}.json`,
          sub("refuter"),
        ).kind,
      ).toBe("allow");
    }
  });

  it.each([
    [
      "wrong phase",
      "verifying",
      "round-1/triage/f-0123456789ab.independent.json",
    ],
    [
      "wrong round",
      "triaging",
      "round-2/triage/f-0123456789ab.independent.json",
    ],
    ["unknown lens", "triaging", "round-1/triage/f-0123456789ab.style.json"],
    ["bad finding id", "triaging", "round-1/triage/finding.independent.json"],
    [
      "nested path",
      "triaging",
      "round-1/triage/sub/f-0123456789ab.independent.json",
    ],
    ["not a verdict", "triaging", "round-1/security.json"],
  ])("denies a refuter write: %s", (_name, phase, file) => {
    const v = view(tempRoot(), { phase: phase as "triaging", round: 1 });
    expect(checkWritePath(v, `${V}/${file}`, sub("refuter")).kind).toBe("deny");
  });

  it("denies a verdict to a verifier role", () => {
    const v = view(tempRoot(), { phase: "triaging", round: 1 });
    expect(
      checkWritePath(
        v,
        `${V}/round-1/triage/f-0123456789ab.independent.json`,
        sub("security"),
      ).kind,
    ).toBe("deny");
  });
});

describe("locked tests (AC-2)", () => {
  const TESTS = [
    "src/x.test.ts",
    "src/deep/y.test.ts",
    "testdata/a.json",
    "testdata/sub/b.txt",
  ];

  it.each(
    PHASES.filter((p) => p !== "test-authoring" && p !== "extending-tests"),
  )("denies test files in phase %s and names the conflict command", (phase) => {
    const v = view(tempRoot(), { phase });
    for (const path of TESTS) {
      const reason = denied(checkWritePath(v, path, MAIN));
      expect(reason, `${phase} ${path}`).toContain(
        `aidlc-gate conflict --bolt ${BOLT}`,
      );
    }
  });

  it.each(["test-authoring", "extending-tests"] as const)(
    "allows test files in phase %s",
    (phase) => {
      const v = view(tempRoot(), { phase });
      for (const path of TESTS) {
        expect(checkWritePath(v, path, MAIN).kind, path).toBe("allow");
      }
    },
  );

  it("applies to worker roles too: an implementer cannot edit tests", () => {
    const v = view(tempRoot(), { phase: "implementing" });
    expect(checkWritePath(v, "src/x.test.ts", sub(null, "impl-1")).kind).toBe(
      "deny",
    );
  });

  it("reports whether tests are guarded for a phase", () => {
    expect(testsGuarded(view(tempRoot(), { phase: "implementing" }))).toBe(
      true,
    );
    expect(testsGuarded(view(tempRoot(), { phase: "test-authoring" }))).toBe(
      false,
    );
    expect(testsGuarded(view(tempRoot(), { phase: "extending-tests" }))).toBe(
      false,
    );
  });
});

describe("production files in test phases (AC-3)", () => {
  it.each(["test-authoring", "extending-tests"] as const)(
    "denies a production file that is not a stub in %s",
    (phase) => {
      const v = view(tempRoot(), { phase, stubFiles: ["src/stub.ts"] });
      expect(denied(checkWritePath(v, "src/x.ts", MAIN))).toMatch(/stub/);
      expect(denied(checkWritePath(v, "src/deep/z.ts", MAIN))).toMatch(/stub/);
    },
  );

  it("allows a declared stub file", () => {
    const v = view(tempRoot(), {
      phase: "test-authoring",
      stubFiles: ["src/stub.ts"],
    });
    expect(checkWritePath(v, "src/stub.ts", MAIN).kind).toBe("allow");
  });

  it("allows production files in implementing", () => {
    const v = view(tempRoot(), { phase: "implementing" });
    expect(checkWritePath(v, "src/x.ts", MAIN).kind).toBe("allow");
  });

  it("allows files that are neither tests nor production in every phase", () => {
    for (const phase of PHASES) {
      const v = view(tempRoot(), { phase });
      for (const path of [
        "docs/readme.md",
        "README.md",
        `memory-bank/bolts/${BOLT}/vc-03-implementation-notes.md`,
        `memory-bank/bolts/${BOLT}/bolt.md`,
      ]) {
        expect(checkWritePath(v, path, MAIN).kind, `${phase} ${path}`).toBe(
          "allow",
        );
      }
    }
  });
});

describe("degraded view (state that cannot be validated)", () => {
  it("guards the verification directory and nothing else", () => {
    const v = view(tempRoot(), { degraded: true });
    expect(denied(checkWritePath(v, `${V}/state.json`, MAIN))).toContain(
      "managed by aidlc-gate",
    );
    expect(checkWritePath(v, "src/x.test.ts", MAIN).kind).toBe("allow");
    expect(checkWritePath(v, "src/x.ts", MAIN).kind).toBe("allow");
  });
});
