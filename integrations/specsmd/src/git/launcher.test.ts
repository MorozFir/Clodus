// EN: Tests of story cli-entrypoint-and-exit-codes AC-4: the `aidlc-git` launcher and the package `bin` entry.
// RU: Тесты истории cli-entrypoint-and-exit-codes AC-4: launcher `aidlc-git` и запись `bin` пакета.
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  PACKAGE_ROOT,
  cleanupTempDirs,
  gitSync,
  makeExecutable,
  makeTempDir,
} from "../shared/test-helpers.js";

afterEach(cleanupTempDirs);

const LAUNCHER = join(PACKAGE_ROOT, "bin", "aidlc-git");

// EN: Repository with a copy of the launcher and a stub `dist/bin/aidlc-git.js` that echoes its arguments.
// RU: Репозиторий с копией launcher и заглушкой `dist/bin/aidlc-git.js`, которая выводит свои аргументы.
function makeProject(): string {
  const root = makeTempDir("aidlc-git-launch-");
  gitSync(root, "init", "-q", "-b", "main");
  const bin = join(root, "integrations", "specsmd", "bin");
  mkdirSync(bin, { recursive: true });
  copyFileSync(LAUNCHER, join(bin, "aidlc-git"));
  makeExecutable(join(bin, "aidlc-git"));
  const dist = join(root, "integrations", "specsmd", "dist", "bin");
  mkdirSync(dist, { recursive: true });
  writeFileSync(
    join(dist, "aidlc-git.js"),
    'process.stdout.write(JSON.stringify({ name: "aidlc-git", args: process.argv.slice(2) }));\n' +
      "process.exit(Number(process.env.STUB_EXIT ?? 0));\n",
  );
  return root;
}

function launch(
  root: string,
  args: string[],
  options: { cwd?: string; env?: NodeJS.ProcessEnv } = {},
) {
  const result = spawnSync(
    join(root, "integrations", "specsmd", "bin", "aidlc-git"),
    args,
    {
      cwd: options.cwd ?? root,
      encoding: "utf8",
      env: { ...process.env, ...options.env },
    },
  );
  return { status: result.status, stdout: result.stdout };
}

describe("aidlc-git launcher", () => {
  it("cli-entrypoint-and-exit-codes AC-4 bin/aidlc-git is an executable POSIX sh script", () => {
    expect(existsSync(LAUNCHER)).toBe(true);
    expect(statSync(LAUNCHER).mode & 0o111).not.toBe(0);
    expect(readFileSync(LAUNCHER, "utf8").startsWith("#!/bin/sh\n")).toBe(true);
  });

  it("cli-entrypoint-and-exit-codes AC-4 the package bin entry aidlc-git points to dist/bin/aidlc-git.js", () => {
    const manifest = JSON.parse(
      readFileSync(join(PACKAGE_ROOT, "package.json"), "utf8"),
    ) as { bin?: Record<string, string> };
    expect(manifest.bin?.["aidlc-git"]).toBe("dist/bin/aidlc-git.js");
  });

  it("cli-entrypoint-and-exit-codes AC-4 the launcher starts dist/bin/aidlc-git.js with arguments and exit code unchanged", () => {
    expect(existsSync(LAUNCHER)).toBe(true);
    const root = makeProject();
    const nested = join(root, "deep", "dir");
    mkdirSync(nested, { recursive: true });
    const result = launch(root, ["id", "new", "a b", "--slug=$HOME", ""], {
      cwd: nested,
    });
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({
      name: "aidlc-git",
      args: ["id", "new", "a b", "--slug=$HOME", ""],
    });
    expect(launch(root, [], { env: { STUB_EXIT: "4" } }).status).toBe(4);
  });
});
