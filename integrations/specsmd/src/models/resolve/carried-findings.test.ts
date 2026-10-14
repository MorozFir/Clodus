import {
  copyFileSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  symlinkSync,
} from "node:fs";
import * as fsPromises from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { assessComplexity } from "../complexity/rubric.js";
import {
  assignmentFile,
  boltData,
  cleanupTempDirs,
  makeRoot,
  makeTempDir,
  parseJson,
  patchIn,
  raised,
  rejected,
  runIn,
} from "../cli/test-helpers.js";
import { ASSIGNMENT_FILE, freezeBolt, readFrozenAssignment } from "./freeze.js";
import type { FreezeOptions } from "./freeze.js";
import { resolveStage } from "./resolve.js";
import {
  FIXTURE_AGENTS,
  VERIFY_IMPLEMENTER,
  VERIFY_SECURITY,
  configError,
  contextWith,
  freezeCatalogue,
  personalWith,
  projectWith,
  resolutionError,
} from "./test-helpers.js";
import type { BoltModels, FrozenAssignment, ResolveContext } from "./types.js";

// EN: Pass-through `link` that a test can make fail once.
// RU: `link` со сквозным вызовом, который тест может один раз заставить завершиться ошибкой.
vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof fsPromises>();
  return { ...actual, link: vi.fn(actual.link) };
});

beforeEach(() => {
  vi.mocked(fsPromises.link).mockReset();
});

afterEach(cleanupTempDirs);

// EN: The reader with the expected bolt id as the second argument.
// RU: Чтение с ожидаемым идентификатором болта вторым аргументом.
const readFrozenFor: (
  boltDir: string,
  boltId?: string,
) => FrozenAssignment | null = readFrozenAssignment;

const TDD = "tdd-verified-construction-bolt";
const NOW = new Date("2026-02-03T04:05:06.000Z");

function freezeOptions(boltDir: string, boltId: string): FreezeOptions {
  return {
    ...contextWith({ catalogue: freezeCatalogue() }),
    boltDir,
    boltId,
    boltType: TDD,
    now: () => NOW,
  };
}

function newBoltDir(name: string): string {
  const dir = join(makeTempDir("aidlc-carried-"), name);
  mkdirSync(dir, { recursive: true });
  return dir;
}

const medium: BoltModels["complexity"] = { level: "medium", source: "rubric" };

// EN: Context without discovered models: only the role definitions can answer.
// RU: Контекст без обнаруженных моделей: ответить могут только определения ролей.
function undiscovered(patch: Partial<ResolveContext>): ResolveContext {
  return contextWith({
    project: projectWith({ clients: {}, ...(patch.project ?? {}) }),
    agentsDir: FIXTURE_AGENTS,
    ...patch,
  });
}

describe("carried findings of the resolution core", () => {
  it("definition path keeps the dropped note", () => {
    const lists: {
      list: string;
      context: (source: "personal" | "pin") => ResolveContext;
    }[] = [
      {
        list: "forbidden_models",
        context: (source) =>
          withExplicit(source, {
            project: projectWith({
              clients: {},
              constraints: { forbidden_models: ["model-x"] },
            }),
          }),
      },
      {
        list: "allowed_models",
        context: (source) =>
          withExplicit(source, {
            project: projectWith({
              clients: {},
              constraints: { allowed_models: ["model-def"] },
            }),
          }),
      },
      {
        list: "unavailable_models",
        context: (source) =>
          withExplicit(source, {
            personal: personalWith({ unavailable_models: ["model-x"] }),
          }),
      },
    ];
    for (const { list, context } of lists) {
      for (const source of ["personal", "pin"] as const) {
        const label = `${list}/${source}`;
        const result = resolveStage(context(source), VERIFY_IMPLEMENTER);
        expect(result.source, label).toBe("definition");
        expect(result.model, label).toBe("model-def");
        expect(result.notes, label).toContain(`dropped: model-x (${list})`);
      }
    }

    const failing = withExplicit("personal", {
      project: projectWith({
        clients: {},
        constraints: { forbidden_models: ["model-x"] },
      }),
    });
    const noDefinition = resolutionError(
      raised(() => resolveStage(failing, VERIFY_SECURITY)),
    );
    expect(noDefinition.message).toContain(
      "dropped: model-x (forbidden_models)",
    );

    const both = withExplicit("personal", {
      project: projectWith({
        clients: {},
        constraints: { forbidden_models: ["model-x", "model-def"] },
      }),
    });
    const refused = resolutionError(
      raised(() => resolveStage(both, VERIFY_IMPLEMENTER)),
    );
    expect(refused.message).toContain(
      "dropped: model-x (forbidden_models); dropped: model-def (forbidden_models)",
    );
  });

  it("symlinked models directory or assignment file is refused", async () => {
    // EN: A valid frozen file that lives outside the bolt.
    // RU: Корректный замороженный файл, лежащий вне болта.
    const source = newBoltDir("source");
    await freezeBolt(freezeOptions(source, "bolt-x"));
    const real = join(source, ASSIGNMENT_FILE);
    const realText = readFileSync(real, "utf8");

    const linkedModels = newBoltDir("linked-models");
    const outside = newBoltDir("outside");
    symlinkSync(outside, join(linkedModels, "models"));
    const dirError = configError(
      await rejected(() => freezeBolt(freezeOptions(linkedModels, "bolt-x"))),
    );
    expect(dirError.message).toContain(join(linkedModels, "models"));
    expect(readdirSync(outside)).toEqual([]);
    const forcedDir = configError(
      await rejected(() =>
        freezeBolt({ ...freezeOptions(linkedModels, "bolt-x"), force: true }),
      ),
    );
    expect(forcedDir.message).toContain(join(linkedModels, "models"));
    expect(readdirSync(outside)).toEqual([]);

    const readThroughDir = newBoltDir("read-dir");
    const modelsReal = newBoltDir("models-real");
    copyFileSync(real, join(modelsReal, "assignment.json"));
    symlinkSync(modelsReal, join(readThroughDir, "models"));
    const readDir = configError(
      raised(() => readFrozenFor(readThroughDir, "bolt-x")),
    );
    expect(readDir.message).toContain(join(readThroughDir, "models"));

    for (const force of [false, true]) {
      const linkedFile = newBoltDir("linked-file");
      mkdirSync(join(linkedFile, "models"));
      const target = join(linkedFile, ASSIGNMENT_FILE);
      symlinkSync(real, target);
      const error = configError(
        await rejected(() =>
          freezeBolt({ ...freezeOptions(linkedFile, "bolt-x"), force }),
        ),
      );
      expect(error.message).toContain(target);
      expect(lstatSync(target).isSymbolicLink()).toBe(true);
      expect(readFileSync(real, "utf8")).toBe(realText);
      const read = configError(
        raised(() => readFrozenFor(linkedFile, "bolt-x")),
      );
      expect(read.message).toContain(target);
    }

    const root = makeRoot();
    const boltDir = join(root, "memory-bank", "bolts", "alpha");
    mkdirSync(join(boltDir, "models"));
    symlinkSync(real, join(boltDir, ASSIGNMENT_FILE));
    const resolved = await runIn(root, [
      "resolve",
      "--stage",
      "master.route",
      "--bolt",
      "alpha",
    ]);
    expect(resolved.code).toBe(5);
    expect(resolved.stderr).toContain("assignment.json");
    const frozenRoot = makeRoot();
    const outsideRoot = newBoltDir("outside-root");
    symlinkSync(
      outsideRoot,
      join(frozenRoot, "memory-bank", "bolts", "alpha", "models"),
    );
    const cli = await runIn(frozenRoot, ["freeze", "--bolt", "alpha"]);
    expect(cli.code).toBe(5);
    expect(cli.stderr).toContain("models");
    expect(readdirSync(outsideRoot)).toEqual([]);
  });

  it("frozen file of another bolt is refused", async () => {
    const boltDir = newBoltDir("bolt-mine");
    await freezeBolt(freezeOptions(boltDir, "bolt-other"));
    expect(readFrozenFor(boltDir, "bolt-other")?.bolt).toBe("bolt-other");
    const error = configError(
      raised(() => readFrozenFor(boltDir, "bolt-mine")),
    );
    expect(error.message).toContain("assignment.json");
    expect(error.issues.map((issue) => issue.path)).toContain("bolt");

    const root = makeRoot();
    const alphaDir = join(root, "memory-bank", "bolts", "alpha");
    await freezeBolt(freezeOptions(alphaDir, "bolt-other"));
    expect(readFileSync(assignmentFile(root, "alpha"), "utf8")).toContain(
      "bolt-other",
    );
    const run = await runIn(root, [
      "resolve",
      "--stage",
      "master.route",
      "--bolt",
      "alpha",
    ]);
    expect(run.code).toBe(5);
    expect(run.stderr).toContain("assignment.json");
    expect(run.stderr).toContain("bolt");
    const own = makeRoot();
    expect((await runIn(own, ["freeze", "--bolt", "alpha"])).code).toBe(0);
    const ok = await runIn(own, [
      "resolve",
      "--stage",
      "verify.implementer",
      "--bolt",
      "alpha",
      "--json",
    ]);
    expect(ok.code).toBe(0);
    expect(parseJson(ok.stdout)["source"]).toBe("frozen");
  });

  it("null risk is treated as no flags", async () => {
    const scores = {
      avg_complexity: 2,
      avg_uncertainty: 2,
      max_dependencies: 2,
      testing_scope: 2,
    };
    expect(() => assessComplexity(scores, null)).not.toThrow();
    const result = assessComplexity(scores, null);
    expect(result.risk).toEqual([]);
    expect(result.level).toBe("medium");
    expect(result.score).toBe(8);
    expect(result.rationale).toBe("score 8 (2+2+2+2) -> medium");
    expect(assessComplexity(scores, null)).toEqual(
      assessComplexity(scores, undefined),
    );

    const root = makeRoot();
    patchIn(
      root,
      "memory-bank/bolts/rubric-bolt/bolt.md",
      "models:\n  pin: null",
      "models:\n  complexity:\n    level: low\n    source: rubric\n    score: 7\n    risk: null\n    rationale: stored\n    override_reason: null\n  pin: null",
    );
    const run = await runIn(root, ["complexity", "--bolt", "rubric-bolt"]);
    expect(run.code).toBe(0);
    const models = boltData(root, "rubric-bolt")["models"] as Record<
      string,
      Record<string, unknown>
    >;
    expect(models["complexity"]?.["risk"]).toEqual([]);
    expect(models["complexity"]?.["level"]).toBe("medium");
  });

  it("non-EEXIST link failure names the target", async () => {
    const boltDir = newBoltDir("bolt-link");
    const target = join(boltDir, ASSIGNMENT_FILE);
    const cause = Object.assign(new Error("operation not permitted"), {
      code: "EPERM",
    });
    vi.mocked(fsPromises.link).mockRejectedValueOnce(cause);
    const error = configError(
      await rejected(() => freezeBolt(freezeOptions(boltDir, "bolt-link"))),
    );
    expect(error.message).toContain(target);
    expect(error.message).toContain("cannot create the file");
    expect(error.cause).toBe(cause);
    const modelsDir = join(boltDir, "models");
    expect(readdirSync(modelsDir)).toEqual([]);
  });
});

// EN: Context whose `verify.*` stage has an explicit model `model-x` from the personal layer or the bolt pin.
// RU: Контекст, где у стадии `verify.*` явная модель `model-x` из персонального слоя или пина болта.
function withExplicit(
  source: "personal" | "pin",
  patch: Partial<ResolveContext>,
): ResolveContext {
  const stages = [VERIFY_IMPLEMENTER, VERIFY_SECURITY];
  if (source === "personal") {
    const base = undiscovered(patch);
    return {
      ...base,
      personal: {
        ...base.personal,
        stages: Object.fromEntries(
          stages.map((stage) => [stage, { model: "model-x" }]),
        ),
      },
    };
  }
  return undiscovered({
    ...patch,
    bolt: { complexity: medium, pin: { model: "model-x" } },
  });
}
