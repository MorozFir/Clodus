import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { PACKAGE_ROOT } from "../../shared/test-helpers.js";
import { cleanupTempDirs, makeRoot, parseJson } from "./test-helpers.js";

afterEach(cleanupTempDirs);

describe("aidlc-models launcher", () => {
  it("launcher and bin entry run aidlc-models", () => {
    const manifest = JSON.parse(
      readFileSync(join(PACKAGE_ROOT, "package.json"), "utf8"),
    ) as { bin: Record<string, string> };
    expect(manifest.bin["aidlc-models"]).toBe("dist/bin/aidlc-models.js");

    const entryFile = join(PACKAGE_ROOT, "src", "bin", "aidlc-models.ts");
    expect(existsSync(entryFile)).toBe(true);
    const entry = readFileSync(entryFile, "utf8");
    expect(entry.startsWith("#!/usr/bin/env node")).toBe(true);
    expect(entry).toContain("runModelsCli");

    const launcher = join(PACKAGE_ROOT, "bin", "aidlc-models");
    expect(existsSync(launcher)).toBe(true);
    const script = readFileSync(launcher, "utf8");
    expect(script.startsWith("#!/bin/sh")).toBe(true);
    expect(script).toContain('NAME="aidlc-models"');
    // EN: Some executable bit, whatever the umask of the checkout (`0o755` or `0o775`).
    // RU: Какой-либо бит исполнения при любом umask checkout (`0o755` или `0o775`).
    expect(statSync(launcher).mode & 0o111).not.toBe(0);

    const root = makeRoot();
    const result = spawnSync(
      launcher,
      [
        "resolve",
        "--stage",
        "construction.ddd.implement",
        "--bolt",
        "alpha",
        "--json",
      ],
      { cwd: root, encoding: "utf8" },
    );
    expect(result.error).toBeUndefined();
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    const parsed = parseJson(result.stdout);
    expect(parsed["model"]).toBe("model-d");
    expect(parsed["stage"]).toBe("construction.ddd.implement");
  });
});
