// EN: Scans of the production sources of `integrations/specsmd/src`: no bare `orca` program word, one probe, one backend
// EN: selection and one Orca launch builder, no `--worktree current`, the delegate module reduced to what the hook uses
// EN: (stories orca-binary-resolution AC-6, stage-delegation-reconcile AC-2, AC-3, AC-6).
// RU: Проверки production-исходников `integrations/specsmd/src`: нет голого слова программы `orca`, одна проверка, один
// RU: выбор бэкенда и один построитель запуска Orca, нет `--worktree current`, модуль delegate сокращен до того, что
// RU: использует хук (истории orca-binary-resolution AC-6, stage-delegation-reconcile AC-2, AC-3, AC-6).
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { input, makeEnv } from "../hook/test-helpers.js";
import { preToolUse } from "../hook/pre-tool-use.js";
import { makeDelegateRepo } from "../models/delegate/test-helpers.js";
import { PACKAGE_ROOT, cleanupTempDirs } from "../shared/test-helpers.js";

afterEach(cleanupTempDirs);

const SRC = join(PACKAGE_ROOT, "src");

// EN: Production sources: `.ts` files that are neither tests nor test helpers, as paths relative to `src`.
// RU: Production-исходники: файлы `.ts`, не являющиеся тестами и помощниками тестов, пути относительно `src`.
function productionFiles(dir = SRC): string[] {
  const files: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      files.push(...productionFiles(path));
    } else if (
      name.endsWith(".ts") &&
      !name.endsWith(".test.ts") &&
      name !== "test-helpers.ts"
    ) {
      files.push(relative(SRC, path));
    }
  }
  return files.sort();
}

function sourceOf(file: string): string {
  return readFileSync(join(SRC, file), "utf8");
}

function filesMatching(pattern: RegExp): string[] {
  return productionFiles().filter((file) => pattern.test(sourceOf(file)));
}

describe("production sources", () => {
  it("orca-binary-resolution#AC-6 no production file uses the literal orca as the program of an exec call or a launch array", () => {
    // EN: An array whose head is `orca` followed by an Orca subcommand or a spread of arguments (not a list of names).
    // RU: Массив, начинающийся с `orca`, за которым следует подкоманда Orca или развертка аргументов (не список имен).
    const arrayHead =
      /\[\s*["'`]orca["'`]\s*,\s*(?:\.\.\.|["'`](?:status|worktree|orchestration|terminal|skills|--version)\b)/;
    const execHead =
      /\b(?:exec|execFile|execFileSync|spawn|spawnSync|run)\(\s*["'`]orca["'`]/;
    const offenders = productionFiles().filter((file) => {
      const text = sourceOf(file);
      return arrayHead.test(text) || execHead.test(text);
    });
    expect(offenders).toEqual([]);
    expect(filesMatching(/export function resolveOrcaBinary\b/)).toEqual([
      "run/orca-binary.ts",
    ]);
  });

  it("stage-delegation-reconcile#AC-2 one probe, one backend selection and one launch builder exist and aidlc-run start uses them", () => {
    expect(filesMatching(/function probeOrca\b/)).toEqual([
      "run/orca-binary.ts",
    ]);
    expect(filesMatching(/function selectBackend\b/)).toEqual([
      "run/select.ts",
    ]);
    expect(filesMatching(/function buildOrcaLaunch\b/)).toEqual([
      "run/launch.ts",
    ]);
    expect(
      filesMatching(/function (?:selectExecutor|orcaLaunchArgs)\b/),
    ).toEqual([]);
    expect(filesMatching(/["'`]worker-start["'`]/)).toEqual(["run/launch.ts"]);
    for (const file of ["delegate.ts", "command.ts", "orca.ts"]) {
      expect(
        existsSync(join(SRC, "models", "delegate", file)),
        `models/delegate/${file}`,
      ).toBe(false);
    }
    const executor = sourceOf("models/delegate/executor.ts");
    expect(executor).not.toMatch(/\bprobeOrca\b|\bselectExecutor\b/);
    const start = sourceOf("run/start.ts");
    for (const name of ["selectBackend", "probeOrca", "buildOrcaLaunch"]) {
      expect(start, name).toMatch(new RegExp(`\\b${name}\\b`));
    }
  });

  it("stage-delegation-reconcile#AC-3 no production file builds a launch with --worktree current", () => {
    expect(
      filesMatching(
        /["'`]--worktree["'`]\s*,\s*["'`]current["'`]|--worktree current/,
      ),
    ).toEqual([]);
  });

  it("stage-delegation-reconcile#AC-6 the delegate module keeps only nativeModelPattern and the hook still forces the role model and effort", async () => {
    expect(existsSync(join(SRC, "models", "delegate", "delegate.ts"))).toBe(
      false,
    );
    expect(sourceOf("hook/agent-rules.ts")).toContain("nativeModelPattern");
    const root = makeDelegateRepo();
    const call = {
      subagent_type: "aidlc-implementer",
      description: "implement the bolt",
      prompt: "Implement the planned units.",
    };
    const decision = await preToolUse(
      input({
        event: "PreToolUse",
        toolName: "Agent",
        toolInput: call,
        cwd: root,
      }),
      makeEnv(),
    );
    expect(decision).toEqual({
      kind: "update",
      updatedInput: { ...call, model: "mira", effort: "m" },
    });
  });
});
