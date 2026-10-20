// EN: Wiring of `aidlc-run` into the package and the repository: launcher, bin entry, entry point, catalogue key, ignored
// EN: run files, removed `aidlc-models delegate` and the skill texts of the one execution model.
// RU: Подключение `aidlc-run` к пакету и репозиторию: launcher, запись bin, точка входа, ключ каталога, игнорируемые
// RU: файлы запусков, удаленный `aidlc-models delegate` и тексты навыков единой модели выполнения.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { parse } from "yaml";
import { runModelsCli } from "../src/models/cli/main.js";
import { runRun } from "../src/run/test-helpers.js";
import {
  PACKAGE_ROOT,
  REPOSITORY_ROOT,
  cleanupTempDirs,
  makeTempDir,
} from "../src/shared/test-helpers.js";

afterEach(cleanupTempDirs);

function repositoryText(relative: string): string {
  const path = join(REPOSITORY_ROOT, relative);
  return existsSync(path) ? readFileSync(path, "utf8") : "";
}

describe("aidlc-run wiring", () => {
  it("bolt-runner-contract#AC-1 the launcher, the entry point and the bin entry exist and the command line lists start and finish", async () => {
    const launcher = join(PACKAGE_ROOT, "bin", "aidlc-run");
    expect(existsSync(launcher)).toBe(true);
    expect(statSync(launcher).mode & 0o111).not.toBe(0);
    const models = readFileSync(
      join(PACKAGE_ROOT, "bin", "aidlc-models"),
      "utf8",
    );
    expect(readFileSync(launcher, "utf8")).toBe(
      models.replaceAll("aidlc-models", "aidlc-run"),
    );
    const pkg = JSON.parse(
      readFileSync(join(PACKAGE_ROOT, "package.json"), "utf8"),
    ) as { bin: Record<string, string> };
    expect(pkg.bin["aidlc-run"]).toBe("dist/bin/aidlc-run.js");
    const entry = join(PACKAGE_ROOT, "src", "bin", "aidlc-run.ts");
    expect(existsSync(entry)).toBe(true);
    expect(readFileSync(entry, "utf8")).toContain("../run/cli.js");
    const help = await runRun(makeTempDir("aidlc-run-wiring-"), ["--help"]);
    expect(help.code).toBe(0);
    expect(help.stdout).toMatch(/^\s+start\s/m);
    expect(help.stdout).toMatch(/^\s+finish\s/m);
  });

  it("bolt-runner-contract#AC-8 the catalogue has the stage key construction.worker", () => {
    const catalogue = parse(
      repositoryText(".specsmd/aidlc/model-catalog.yaml"),
    ) as { stages: Record<string, unknown> };
    expect(catalogue.stages["construction.worker"]).toEqual({
      by_complexity: { low: "standard", medium: "standard", high: "deep" },
    });
  });

  it("runner-plan#PC-12 the repository ignores run-state.json of every intent and the run directory of every bolt", () => {
    const lines = repositoryText(".gitignore").split("\n");
    expect(lines).toContain("memory-bank/intents/*/run-state.json");
    expect(lines).toContain("memory-bank/bolts/*/run/");
    for (const path of [
      "memory-bank/intents/demo-intent-1a2b3c4d/run-state.json",
      "memory-bank/bolts/demo-bolt-1a2b3c4d/run/brief.md",
      "memory-bank/bolts/demo-bolt-1a2b3c4d/run/permissions.json",
    ]) {
      const check = spawnSync(
        "git",
        ["check-ignore", "-q", "--no-index", path],
        {
          cwd: REPOSITORY_ROOT,
          env: { PATH: process.env["PATH"], HOME: process.env["HOME"] },
        },
      );
      expect(check.status, path).toBe(0);
    }
  });

  it("stage-delegation-reconcile#AC-4 aidlc-models no longer lists delegate and its tests are removed from the delegate module", async () => {
    let stdout = "";
    const code = await runModelsCli(["--help"], {
      stdout: (text) => {
        stdout += text;
      },
      stderr: () => undefined,
      env: {},
      cwd: makeTempDir("aidlc-models-help-"),
    });
    expect(code).toBe(0);
    expect(stdout).not.toMatch(/^\s+delegate\s/m);
    for (const file of [
      "src/models/delegate/command.test.ts",
      "src/models/delegate/delegate-extra.test.ts",
      "src/models/delegate/executor.test.ts",
      "src/models/delegate/orca.test.ts",
      "test/models-e2e/delegation.test.ts",
    ]) {
      expect(existsSync(join(PACKAGE_ROOT, file)), file).toBe(false);
    }
  });

  it("stage-delegation-reconcile#AC-5 the skill and the bolt type describe aidlc-run start and finish and no removed command", () => {
    const skill = repositoryText(
      ".specsmd/aidlc/skills/construction/bolt-start.md",
    );
    const boltType = repositoryText(
      ".specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md",
    );
    expect(skill).not.toBe("");
    expect(boltType).not.toBe("");
    for (const text of [skill, boltType]) {
      expect(text).not.toContain("aidlc-models delegate");
    }
    expect(skill).toContain("aidlc-run start");
    expect(skill).toContain("aidlc-run finish");
    const roleModels = boltType.slice(
      boltType.indexOf("## Role Models"),
      boltType.indexOf("## Stages"),
    );
    expect(roleModels).toMatch(/subagent/);
    expect(roleModels).toContain("aidlc-run start");
  });
});
