// EN: Builds the installer package once per test run: TypeScript compilation (`npm run build`) and assembly
// EN: (`node dist/cli/build.js`). The setup never throws; it provides the results to the tests, which assert them, so a
// EN: failed build is reported as a failed test. integrations/specsmd is not rebuilt: its dist is used as built.
// RU: Собирает пакет установщика один раз за запуск тестов: компиляция TypeScript (`npm run build`) и сборка
// RU: (`node dist/cli/build.js`). Подготовка никогда не выбрасывает; она передает результаты тестам, которые их
// RU: проверяют, поэтому неудачная сборка видна как упавший тест. integrations/specsmd не пересобирается: его dist
// RU: используется как есть.
import { spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import { join } from "node:path";
import type { TestProject } from "vitest/node";
import { INSTALLER_DIR, REPO_ROOT, type StepResult } from "./paths.js";

declare module "vitest" {
  export interface ProvidedContext {
    installerCompile: StepResult;
    installerAssemble: StepResult;
  }
}

function run(command: string, args: readonly string[]): StepResult {
  const result = spawnSync(command, args, {
    cwd: REPO_ROOT,
    encoding: "utf8",
    timeout: 120_000,
  });
  const error = result.error === undefined ? "" : String(result.error);
  return {
    status: result.status,
    output: `${result.stdout}\n${result.stderr}\n${error}`.trim(),
  };
}

export default function setup(project: TestProject): void {
  rmSync(join(INSTALLER_DIR, "dist"), { recursive: true, force: true });
  const compile = run("npm", ["run", "build", "-w", "integrations/installer"]);
  const assemble =
    compile.status === 0
      ? run(process.execPath, [join(INSTALLER_DIR, "dist", "cli", "build.js")])
      : { status: null, output: "skipped: compilation failed" };
  project.provide("installerCompile", compile);
  project.provide("installerAssemble", assemble);
}
