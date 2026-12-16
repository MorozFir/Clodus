// EN: Tests of story stub-files-amend (plan design decision 5): `aidlc-gate stub-files --bolt <id> --files <a,b,...>`
// EN: replaces `config.stub_files` of the snapshot in `planning` and in `test-authoring` before red, logs history event
// EN: `stub-files` (before -> after), validates the entries, and is refused after red with the phase named.
// RU: Тесты истории stub-files-amend (проектное решение 5 плана): `aidlc-gate stub-files --bolt <id> --files <a,b,...>`
// RU: заменяет `config.stub_files` снимка в `planning` и в `test-authoring` до red, записывает событие истории
// RU: `stub-files` (до -> после), проверяет элементы и отклоняется после red с названием фазы.
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  SELECTION_KEYS,
} from "../../shared/test-helpers.js";
import {
  BASE_TESTS,
  BOLT,
  BOLT_FILE,
  failing,
  gateOutput,
  passing,
  Project,
  T_ONE,
  T_TWO,
  watchedFiles,
  type GateRun,
} from "./test-helpers.js";
import type { LoopState } from "./types.js";

afterEach(cleanupTempDirs);

const SLOW = 240_000;
const OLD_STUB = "src/old.ts";

/**
 * EN: A project whose bolt declares `verification.stub_files: [src/old.ts]`, initialised: phase `planning`.
 * RU: Проект, болт которого объявляет `verification.stub_files: [src/old.ts]`, после init: фаза `planning`.
 */
async function planning(): Promise<Project> {
  const project = new Project();
  project.write({
    [BOLT_FILE]: `---\nid: ${BOLT}\nstatus: in-progress\ntype: tdd-verified-construction-bolt\nverification:\n${SELECTION_KEYS}  stub_files:\n    - ${OLD_STUB}\n---\n\n# Bolt\n`,
  });
  await project.must("init", "--bolt", BOLT);
  expect(project.state().config.stub_files).toEqual([OLD_STUB]);
  return project;
}

async function testAuthoring(): Promise<Project> {
  const project = await planning();
  await project.must(
    "checkpoint",
    "--bolt",
    BOLT,
    "--name",
    "plan",
    "--approved-by",
    "hana",
  );
  await project.must("phase", "--bolt", BOLT, "--set", "test-authoring");
  return project;
}

function amend(project: Project, files: string): Promise<GateRun> {
  return project.run("stub-files", "--bolt", BOLT, "--files", files);
}

// EN: The snapshot without its stub list, to check that nothing else of the configuration changes.
// RU: Снимок без списка заглушек, чтобы проверить, что больше ничего в конфигурации не меняется.
function configWithoutStubs(state: LoopState): Record<string, unknown> {
  const rest: Record<string, unknown> = { ...state.config };
  delete rest["stub_files"];
  return rest;
}

/**
 * EN: Checks the history entry `stub-files` of an amend from `before` to `after`.
 * RU: Проверяет запись истории `stub-files` для поправки с `before` на `after`.
 */
function expectLogged(
  state: LoopState,
  before: readonly string[],
  after: readonly string[],
): void {
  const entry = state.history.at(-1);
  expect(entry?.event).toBe("stub-files");
  const detail = entry?.detail ?? "";
  const arrow = detail.indexOf("->");
  expect(arrow, detail).toBeGreaterThan(-1);
  for (const file of before) {
    expect(detail.slice(0, arrow), detail).toContain(file);
  }
  for (const file of after) {
    expect(detail.slice(arrow), detail).toContain(file);
  }
}

describe("stub-files-amend AC-1 the amend command updates the snapshot before red and logs the change", () => {
  it(
    "stub-files-amend AC-1 in planning the amend replaces config.stub_files and logs a stub-files history event",
    async () => {
      const project = await planning();
      const before = project.state();

      const run = await amend(project, "src/a.ts,src/gate/b.ts");

      expect(run.code, gateOutput(run)).toBe(0);
      const after = project.state();
      expect(after.config.stub_files).toEqual(["src/a.ts", "src/gate/b.ts"]);
      expect(after.phase).toBe("planning");
      expect(configWithoutStubs(after)).toEqual(configWithoutStubs(before));
      expect(after.history).toHaveLength(before.history.length + 1);
      expectLogged(after, [OLD_STUB], ["src/a.ts", "src/gate/b.ts"]);
    },
    SLOW,
  );

  it(
    "stub-files-amend AC-1 in test-authoring before red the amend replaces config.stub_files and keeps the phase",
    async () => {
      const project = await testAuthoring();
      const before = project.state();
      expect(before.last_red).toBeNull();

      const run = await amend(project, "src/new.ts");

      expect(run.code, gateOutput(run)).toBe(0);
      const after = project.state();
      expect(after.config.stub_files).toEqual(["src/new.ts"]);
      expect(after.phase).toBe("test-authoring");
      expect(after.last_red).toBeNull();
      expect(configWithoutStubs(after)).toEqual(configWithoutStubs(before));
      expectLogged(after, [OLD_STUB], ["src/new.ts"]);
    },
    SLOW,
  );

  it(
    "stub-files-amend AC-1 entries are trimmed and deduplicated with their order kept",
    async () => {
      const project = await planning();

      const run = await amend(
        project,
        " src/b.ts , src/a.ts,src/b.ts ,  src/a.ts",
      );

      expect(run.code, gateOutput(run)).toBe(0);
      expect(project.state().config.stub_files).toEqual([
        "src/b.ts",
        "src/a.ts",
      ]);
    },
    SLOW,
  );

  it(
    "stub-files-amend AC-1 entries outside the repository, absolute or with control characters are refused and change nothing",
    async () => {
      const project = await planning();
      const cases: { name: string; files: string; named: string | null }[] = [
        {
          name: "parent prefix",
          files: "../outside.ts",
          named: "../outside.ts",
        },
        {
          name: "parent segment",
          files: "src/../../outside.ts",
          named: "src/../../outside.ts",
        },
        { name: "absolute path", files: "/etc/passwd", named: "/etc/passwd" },
        {
          name: "valid then absolute",
          files: "src/a.ts,/tmp/x.ts",
          named: "/tmp/x.ts",
        },
        { name: "control character", files: "src/a\u0007.ts", named: null },
        { name: "line break", files: "src/a.ts\nsrc/b.ts", named: null },
      ];
      for (const item of cases) {
        const before = watchedFiles(project);

        const run = await amend(project, item.files);

        expect(run.code, `${item.name}: ${gateOutput(run)}`).toBe(2);
        expect(gateOutput(run), item.name).not.toMatch(/unknown command/i);
        if (item.named !== null) {
          expect(gateOutput(run), item.name).toContain(item.named);
        }
        expect(watchedFiles(project), item.name).toEqual(before);
        expect(project.state().config.stub_files, item.name).toEqual([
          OLD_STUB,
        ]);
      }
    },
    SLOW,
  );

  it(
    "stub-files-amend AC-1 property: for any list of valid entries amending twice with the same list leaves the snapshot equal to the list deduplicated in order",
    async () => {
      const project = await planning();
      const entry = fc
        .tuple(
          fc.constantFrom(
            "src/a.ts",
            "src/b.ts",
            "src/gate/c.ts",
            "lib/d-e.ts",
            "src/x_y.ts",
            "integrations/specsmd/src/f.ts",
          ),
          fc.constantFrom("", " ", "  "),
          fc.constantFrom("", " "),
        )
        .map(([path, left, right]) => ({
          path,
          raw: `${left}${path}${right}`,
        }));

      // EN: `fc.check` and one `expect` on its result, so a counterexample fails as an assertion.
      // RU: `fc.check` и один `expect` по его результату, чтобы контрпример падал как проверка утверждения.
      const out = await fc.check(
        fc.asyncProperty(
          fc.array(entry, { minLength: 1, maxLength: 6 }),
          async (entries) => {
            const files = entries.map((item) => item.raw).join(",");
            const expected = [...new Set(entries.map((item) => item.path))];

            const first = await amend(project, files);
            expect(first.code, gateOutput(first)).toBe(0);
            expect(project.state().config.stub_files).toEqual(expected);

            const second = await amend(project, files);
            expect(second.code, gateOutput(second)).toBe(0);
            expect(project.state().config.stub_files).toEqual(expected);
            expect(project.state().phase).toBe("planning");
          },
        ),
        { numRuns: 12, endOnFailure: true },
      );

      expect(out.failed, fc.defaultReportMessage(out) ?? "").toBe(false);
    },
    SLOW,
  );
});

describe("stub-files-amend AC-2 the amend command is refused after red", () => {
  it(
    "stub-files-amend AC-2 refused in locking, implementing and verifying with the phase named and the state unchanged",
    async () => {
      const project = await planning();
      await project.must(
        "checkpoint",
        "--bolt",
        BOLT,
        "--name",
        "plan",
        "--approved-by",
        "hana",
      );
      await project.must("phase", "--bolt", BOLT, "--set", "test-authoring");
      project.writeTests(BASE_TESTS);
      project.writePlan(
        `criteria:\n  "s#AC-1": { tests: ["${T_ONE}"] }\n  "s#AC-2": { tests: ["${T_TWO}"] }\n  "s#EC-1": { manual: "needs a 2 GB file" }`,
      );
      project.setTests(
        [
          failing("splits by heading", "AssertionError: expected 1 to be 2"),
          failing("joins parts", "NotImplementedError: joins"),
        ],
        1,
      );
      project.commitAll("tests and plan");
      await project.must("red", "--bolt", BOLT);
      await project.must("lock", "--bolt", BOLT);

      const refusedIn = async (phase: string): Promise<void> => {
        expect(project.state().phase).toBe(phase);
        const before = watchedFiles(project);

        const run = await amend(project, "src/late.ts");

        expect(run.code, `${phase}: ${gateOutput(run)}`).toBe(2);
        expect(gateOutput(run), phase).toContain(phase);
        expect(gateOutput(run), phase).not.toMatch(/unknown command/i);
        expect(watchedFiles(project), phase).toEqual(before);
        expect(project.state().config.stub_files, phase).toEqual([OLD_STUB]);
      };

      await refusedIn("locking");
      await project.must(
        "checkpoint",
        "--bolt",
        BOLT,
        "--name",
        "tests",
        "--approved-by",
        "hana",
      );
      await refusedIn("implementing");
      project.setTests(
        BASE_TESTS.map((name) => passing(name)),
        0,
      );
      await project.must("green", "--bolt", BOLT);
      await refusedIn("verifying");
    },
    SLOW,
  );

  it(
    "stub-files-amend AC-2 refused in test-authoring after a red attempt with the phase named and the state unchanged",
    async () => {
      const project = await testAuthoring();
      project.writeTests(BASE_TESTS);
      project.writePlan(
        `criteria:\n  "s#AC-1": { tests: ["${T_ONE}"] }\n  "s#AC-2": { tests: ["${T_TWO}"] }\n  "s#EC-1": { manual: "needs a 2 GB file" }`,
      );
      // EN: The planned tests pass, so the red gate fails and the bolt stays in test-authoring after the attempt.
      // RU: Запланированные тесты проходят, поэтому красные ворота не пройдены и болт остается в test-authoring.
      project.setTests(
        BASE_TESTS.map((name) => passing(name)),
        0,
      );
      project.commitAll("tests and plan");
      const red = await project.run("red", "--bolt", BOLT);
      expect(red.code, gateOutput(red)).toBe(3);
      expect(project.state().phase).toBe("test-authoring");
      expect(project.state().last_red).not.toBeNull();
      const before = watchedFiles(project);

      const run = await amend(project, "src/late.ts");

      expect(run.code, gateOutput(run)).toBe(2);
      expect(gateOutput(run)).toContain("test-authoring");
      expect(gateOutput(run)).not.toMatch(/unknown command/i);
      expect(watchedFiles(project)).toEqual(before);
      expect(project.state().config.stub_files).toEqual([OLD_STUB]);
    },
    SLOW,
  );
});
