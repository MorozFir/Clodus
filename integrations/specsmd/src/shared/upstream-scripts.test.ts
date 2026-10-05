import { spawnSync } from "node:child_process";
import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { parse } from "yaml";
import {
  PACKAGE_ROOT,
  REPOSITORY_ROOT,
  cleanupTempDirs,
  makeTempDir,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const SCRIPTS = join(REPOSITORY_ROOT, ".specsmd", "aidlc", "scripts");
const FIXTURE = join(
  PACKAGE_ROOT,
  "testdata",
  "node-toolchain-scaffold",
  "memory-bank",
);

// EN: The scripts must resolve their dependencies through the repository node_modules only.
// RU: Скрипты должны находить зависимости только через node_modules репозитория.
function cleanEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  delete env.NODE_PATH;
  return env;
}

function runScript(script: string, cwd: string, args: string[] = []) {
  const result = spawnSync(process.execPath, [join(SCRIPTS, script), ...args], {
    cwd,
    env: cleanEnv(),
    encoding: "utf8",
  });
  return {
    status: result.status,
    output: `${result.stdout}${result.stderr}`,
  };
}

function fixtureCopy(): string {
  const root = makeTempDir("aidlc-fixture-");
  cpSync(FIXTURE, join(root, "memory-bank"), { recursive: true });
  return root;
}

describe("upstream script dependencies", () => {
  it("declares fs-extra and js-yaml in root dependencies with the upstream ranges", () => {
    const manifest = JSON.parse(
      readFileSync(join(REPOSITORY_ROOT, "package.json"), "utf8"),
    ) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    expect(manifest.dependencies?.["fs-extra"]).toBe("^11.1.1");
    expect(manifest.dependencies?.["js-yaml"]).toBe("^4.1.0");
    expect(manifest.devDependencies?.["fs-extra"]).toBeUndefined();
    expect(manifest.devDependencies?.["js-yaml"]).toBeUndefined();
  });

  it("locks both dependencies at the root", () => {
    const lock = JSON.parse(
      readFileSync(join(REPOSITORY_ROOT, "package-lock.json"), "utf8"),
    ) as { packages: Record<string, { version?: string }> };
    expect(lock.packages["node_modules/fs-extra"]?.version).toMatch(/^11\./);
    expect(lock.packages["node_modules/js-yaml"]?.version).toMatch(/^4\./);
  });

  it.each(["status-integrity.cjs", "artifact-validator.cjs"])(
    "runs %s without a module resolution error",
    (script) => {
      const { status, output } = runScript(script, REPOSITORY_ROOT);
      expect(output).not.toContain("Cannot find module");
      expect([0, 1]).toContain(status);
    },
  );

  it("completes a bolt in a temporary memory-bank using the repository node_modules", () => {
    const root = fixtureCopy();
    const { status, output } = runScript("bolt-complete.cjs", root, [
      "fx-bolt",
    ]);
    expect(output).not.toContain("Cannot find module");
    expect(status).toBe(0);

    const bolt = parse(
      readFileSync(
        join(root, "memory-bank/bolts/fx-bolt/bolt.md"),
        "utf8",
      ).split("---")[1] ?? "",
    ) as { status: string; current_stage: unknown; completed: string };
    expect(bolt.status).toBe("complete");
    expect(bolt.current_stage).toBeNull();
    expect(bolt.completed).toMatch(/^2\d{3}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);

    const story = readFileSync(
      join(
        root,
        "memory-bank/intents/fx-intent/units/fx-unit/stories/fx-story.md",
      ),
      "utf8",
    );
    expect(story).toContain("status: complete");
    expect(story).toContain("implemented: true");
    expect(
      readFileSync(
        join(root, "memory-bank/intents/fx-intent/units/fx-unit/unit-brief.md"),
        "utf8",
      ),
    ).toContain("status: complete");
    expect(
      readFileSync(
        join(root, "memory-bank/intents/fx-intent/requirements.md"),
        "utf8",
      ),
    ).toContain("status: complete");
  });

  it("keeps the upstream precondition: a bolt that is not in-progress is rejected by its own logic", () => {
    const root = fixtureCopy();
    const boltFile = join(root, "memory-bank/bolts/fx-bolt/bolt.md");
    writeFileSync(
      boltFile,
      readFileSync(boltFile, "utf8").replace(
        "status: in-progress",
        "status: planned",
      ),
    );
    const { status, output } = runScript("bolt-complete.cjs", root, [
      "fx-bolt",
    ]);
    expect(output).not.toContain("Cannot find module");
    expect(status).toBe(1);
    expect(output).toContain('expected "in-progress"');
  });
});
