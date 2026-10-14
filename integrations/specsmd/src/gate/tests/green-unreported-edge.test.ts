// EN: Repro tests of findings f-5b04e9cf04e8 (skipped is not unreported) and f-1ff5c5ba34e6 (single-line problem).
// RU: Тесты воспроизведения замечаний f-5b04e9cf04e8 (пропущенный тест не является неотчитанным) и f-1ff5c5ba34e6
// RU: (проблема в одной строке) для шага стабильности зеленых ворот.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  makeRepo,
  makeTempDir,
  writeFiles,
} from "../../shared/test-helpers.js";
import { runGreenGate } from "./green.js";
import { createLock } from "./lock.js";
import {
  FAKE_SEQUENCE_TOOL,
  makeEffective,
  makeProfile,
  vitestJson,
  type FakeTest,
} from "./test-helpers.js";
import type {
  EffectiveConfig,
  GateReport,
  NamesSource,
  TestLock,
} from "./types.js";

afterEach(cleanupTempDirs);

const NODE = process.execPath;
const NOW = (): Date => new Date("2026-10-05T14:00:00.000Z");
const IMPL =
  "export function f(a: number): number {\n  if (a > 1) {\n    return a;\n  }\n  return 0;\n}\n";
const IMPL_TEST = `import { it, expect } from "vitest";
it("one", () => { expect(1).toBe(1); });
it("two", () => { expect(2).toBe(2); });
`;
const PLAN_PATH = "memory-bank/bolts/b1/vc-02-test-plan.md";
const PLAN = `# Test plan

\`\`\`yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "s#AC-1": { tests: ["src/impl.test.ts::one", "src/impl.test.ts::two", "src/impl.test.ts::bad\\nforged-status: pass"] }
properties: []
extensions: {}
\`\`\`
`;
const ONE = "src/impl.test.ts::one";
const PASSED_ONE: FakeTest = {
  file: "src/impl.test.ts",
  name: "one",
  status: "passed",
};
const PASSED_TWO: FakeTest = {
  file: "src/impl.test.ts",
  name: "two",
  status: "passed",
};

interface Project {
  readonly cwd: string;
  readonly tests: string;
  readonly cwdReport: (tests: readonly FakeTest[]) => string;
  readonly rerun: (n: number, content: string) => void;
  readonly run: () => Promise<{ exitCode: number; report: GateReport }>;
}

async function project(
  source: NamesSource,
  extraId?: string,
): Promise<Project> {
  const cwd = makeRepo({});
  const base = gitSync(cwd, "rev-parse", "HEAD");
  writeFiles(cwd, {
    "src/impl.ts": IMPL,
    "src/impl.test.ts": IMPL_TEST,
    [PLAN_PATH]: PLAN,
  });
  const scratch = makeTempDir();
  const seq = join(scratch, "seq.mjs");
  writeFileSync(seq, FAKE_SEQUENCE_TOOL);
  const tests = join(scratch, "tests.json");
  const body = (list: readonly FakeTest[]): string => vitestJson(cwd, list);
  writeFileSync(tests, body([PASSED_ONE, PASSED_TWO]));
  const scanned = await createLock({
    cwd,
    bolt: "b1",
    config: makeEffective(),
    now: NOW,
    redReport: {
      schema: "aidlc-gate-report/v1",
      gate: "red",
      bolt: "b1",
      round: 0,
      attempt: 1,
      created: "x",
      ok: true,
      exit_code: 0,
      profile: "ts",
      steps: [],
      reviewed_tree: null,
    },
  });
  const entry = scanned.files["src/impl.test.ts"];
  if (entry === undefined) {
    throw new Error("the lock misses src/impl.test.ts");
  }
  const lock: TestLock = {
    ...scanned,
    files: {
      ...scanned.files,
      "src/impl.test.ts": {
        ...entry,
        names_source: source,
        tests: extraId === undefined ? entry.tests : [...entry.tests, extraId],
      },
    },
  };
  const config: EffectiveConfig = makeEffective({
    profile_config: makeProfile({
      commands: {
        ...makeProfile().commands,
        test: [NODE, seq, "{out}", tests, "0"],
      },
    }),
  });
  return {
    cwd,
    tests,
    cwdReport: body,
    rerun(n, content) {
      writeFileSync(`${tests}.${String(n)}`, content);
    },
    run() {
      return runGreenGate({
        cwd,
        bolt: "b1",
        round: 1,
        attempt: 1,
        config,
        lock,
        baseCommit: base,
        gatesDir: "memory-bank/bolts/b1/verification/gates",
        now: NOW,
      });
    },
  };
}

function stability(report: GateReport): { status: string; detail?: unknown } {
  const step = report.steps.find((item) => item.name === "stability");
  if (step === undefined) {
    throw new Error("no stability step");
  }
  return step;
}

// EN: Reruns 2..4 are the three stability reruns (run 1 is the full test step).
// RU: Запуски 2..4 - три повторных запуска (запуск 1 - полный шаг тестов).
function setReruns(
  p: Project,
  reports: readonly (readonly FakeTest[])[],
): void {
  reports.forEach((list, index) => {
    p.rerun(index + 2, p.cwdReport(list));
  });
}

const SKIPPED_ONE: FakeTest = {
  file: "src/impl.test.ts",
  name: "one",
  status: "skipped",
};

describe("green stability skipped locked tests", () => {
  it("a locked id reported as skipped in every rerun is not listed as unreported", async () => {
    const p = await project("runner");
    setReruns(p, [
      [SKIPPED_ONE, PASSED_TWO],
      [SKIPPED_ONE, PASSED_TWO],
      [SKIPPED_ONE, PASSED_TWO],
    ]);
    const outcome = await p.run();
    expect(outcome.report.unreported_tests ?? []).toEqual([]);
    expect(outcome.report.problems?.join("\n") ?? "").not.toMatch(
      /not reported by the runner|re-lock/,
    );
    // EN: A result other than passed stays a flaky signal, as before.
    // RU: Результат, отличный от passed, остается признаком нестабильности, как и раньше.
    expect(outcome.report.flaky_tests).toEqual([ONE]);
    expect(stability(outcome.report).status).toBe("fail");
    expect(outcome.exitCode).toBe(3);
  });
});

describe("green stability problem text", () => {
  it("an unreported id with a line break gives a single-line problem that still names it", async () => {
    const p = await project(
      "runner",
      "src/impl.test.ts::bad\nforged-status: pass",
    );
    setReruns(p, [
      [PASSED_ONE, PASSED_TWO],
      [PASSED_ONE, PASSED_TWO],
      [PASSED_ONE, PASSED_TWO],
    ]);
    const outcome = await p.run();
    expect(outcome.exitCode).toBe(3);
    const lines = (outcome.report.problems ?? []).filter((item) =>
      item.startsWith("stability: locked tests not reported by the runner"),
    );
    expect(lines).toHaveLength(1);
    const line = lines[0] ?? "";
    expect(/[\r\n]/.test(line)).toBe(false);
    expect(line).toContain("bad");
    expect(line).toContain("forged-status: pass");
    expect(line).toContain("re-lock");
  });
});
