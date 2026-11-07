import { spawnSync } from "node:child_process";
import { readFileSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  gitTestEnv,
  makeExecutable,
  makeRepo,
  makeTempDir,
  PACKAGE_ROOT,
  writeFiles,
} from "../shared/test-helpers.js";

import { runGitHook } from "./git-hook.js";

afterEach(cleanupTempDirs);

function isolatedPath(): string {
  const bin = makeTempDir("scan-bin-");
  const git = spawnSync("which", ["git"], { encoding: "utf8" });
  expect(git.status).toBe(0);
  symlinkSync(git.stdout.trim(), join(bin, "git"));
  symlinkSync(process.execPath, join(bin, "node"));
  return bin;
}

function project(files: Record<string, string> = {}): string {
  const repo = makeRepo(files);
  gitSync(repo, "checkout", "-q", "-b", "feature/scans");
  const module = pathToFileURL(
    join(PACKAGE_ROOT, "dist/hook/git-hook.js"),
  ).href;
  writeFiles(repo, {
    ".git/hooks/pre-commit": `#!${process.execPath}\nimport(${JSON.stringify(module)}).then(async ({runGitHook}) => { process.exitCode = await runGitHook('pre-commit', [], {cwd:process.cwd(), env:process.env, stdin:async()=>'', stderr:text=>process.stderr.write(text)}); });\n`,
  });
  makeExecutable(join(repo, ".git/hooks/pre-commit"));
  return repo;
}

function commit(repo: string, bin: string) {
  return spawnSync(
    "git",
    ["commit", "-q", "-m", "test(scans): update fixture"],
    {
      cwd: repo,
      env: { ...gitTestEnv(), PATH: bin },
      encoding: "utf8",
      timeout: 15_000,
    },
  );
}

function stage(repo: string, files: Record<string, string>): void {
  writeFiles(repo, files);
  gitSync(repo, "add", "-A");
}

function optionalBinary(
  bin: string,
  version: string,
  exitCode: number,
  leak: string,
): string {
  const log = join(bin, "invocation.json");
  writeFiles(bin, {
    gitleaks: `#!${process.execPath}\nconst fs=require('node:fs'); const args=process.argv.slice(2); if(args[0]==='version'){console.log(${JSON.stringify(version)});process.exit(0);} fs.writeFileSync(${JSON.stringify(log)},JSON.stringify(args)); console.error(${JSON.stringify(leak)});process.exit(${String(exitCode)});\n`,
  });
  makeExecutable(join(bin, "gitleaks"));
  return log;
}

const secret = (suffix: string): string => `AKIA${suffix}`;
const suffixes = fc
  .array(
    fc.constantFrom(...Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789")),
    {
      minLength: 16,
      maxLength: 16,
    },
  )
  .map((chars) => chars.join(""));

describe("staged secret commit", () => {
  it("refuses an added secret with path line and rule without creating history", () => {
    const repo = project();
    const before = gitSync(repo, "rev-parse", "HEAD");
    const value = secret("A1B2C3D4E5F6G7H8");
    stage(repo, { "config/sample.txt": `safe\n${value}\n` });
    const result = commit(repo, isolatedPath());
    expect(result.error).toBeUndefined();
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("config/sample.txt");
    expect(result.stderr).toMatch(/sample\.txt[^\n]*\b2\b/);
    expect(result.stderr).toContain("aws-access-key-id");
    expect(result.stderr + result.stdout).not.toContain(value);
    expect(gitSync(repo, "rev-parse", "HEAD")).toBe(before);
  });

  it("property: bounded known secret values never enter refusal diagnostics", () => {
    fc.assert(
      fc.property(suffixes, (suffix) => {
        const repo = project();
        const value = secret(suffix);
        stage(repo, { "sample.txt": `${value}\n` });
        const result = commit(repo, isolatedPath());
        expect(result.error).toBeUndefined();
        expect(result.status).toBe(1);
        expect(result.stderr).toContain("aws-access-key-id");
        expect(result.stderr + result.stdout).not.toContain(value);
      }),
      { numRuns: 8, seed: 6242, includeErrorInReport: true },
    );
  });

  it("property: unchanged secret lines survive bounded unrelated edits", () => {
    fc.assert(
      fc.property(suffixes, fc.integer({ min: 1, max: 8 }), (suffix, count) => {
        const value = secret(suffix);
        const repo = project({ "sample.txt": `${value}\nold\n` });
        stage(repo, { "sample.txt": `${value}\n${"safe\n".repeat(count)}` });
        const result = commit(repo, isolatedPath());
        expect(result.error).toBeUndefined();
        expect(result.status, result.stderr).toBe(0);
        expect(result.stderr).not.toContain("aws-access-key-id");
        expect(result.stderr + result.stdout).not.toContain(value);
      }),
      { numRuns: 6, seed: 6243, includeErrorInReport: true },
    );
  });

  it("uses the staged blob when the worktree has already removed its secret", () => {
    const repo = project();
    stage(repo, { "sample.txt": `${secret("A1B2C3D4E5F6G7H8")}\n` });
    writeFiles(repo, { "sample.txt": "safe\n" });
    const result = commit(repo, isolatedPath());
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("aws-access-key-id");
  });
});

describe("optional staged scanner", () => {
  it("runs the pinned native staged mode and suppresses raw findings", () => {
    const repo = project();
    stage(repo, { "sample.txt": "safe\n" });
    const bin = isolatedPath();
    const raw = "sensitive-output-from-external-scanner";
    const log = optionalBinary(bin, "8.24.2", 1, raw);
    const before = gitSync(repo, "rev-parse", "HEAD");
    const result = commit(repo, bin);
    expect(result.error).toBeUndefined();
    expect(result.status).toBe(1);
    const args: unknown = JSON.parse(readFileSync(log, "utf8"));
    expect(Array.isArray(args)).toBe(true);
    expect((args as unknown[]).slice(0, 4)).toEqual([
      "git",
      "--pre-commit",
      "--redact",
      "--staged",
    ]);
    expect(result.stderr).toContain("gitleaks");
    expect(result.stderr + result.stdout).not.toContain(raw);
    expect(gitSync(repo, "rev-parse", "HEAD")).toBe(before);
  });

  it.each(["absent", "8.23.0"])(
    "prints one notice for %s and retains the own-rule decision",
    (version) => {
      for (const hasSecret of [false, true]) {
        const repo = project();
        const bin = isolatedPath();
        if (version !== "absent")
          optionalBinary(bin, version, 0, "unexpected invocation");
        stage(repo, {
          "sample.txt": hasSecret
            ? `${secret("A1B2C3D4E5F6G7H8")}\n`
            : "safe\n",
        });
        const result = commit(repo, bin);
        expect(result.error).toBeUndefined();
        expect(result.status, result.stderr).toBe(hasSecret ? 1 : 0);
        expect(
          result.stderr.split("\n").filter((line) => /gitleaks/i.test(line)),
        ).toHaveLength(1);
        if (hasSecret) expect(result.stderr).toContain("aws-access-key-id");
        expect(result.stderr).not.toContain("unexpected invocation");
      }
    },
  );
});

function exclusion(path: string): string {
  return `schema: secret-scan-allow/v1\npaths:\n  - path: ${path}\n    reason: reviewed synthetic fixture\n`;
}

async function sourceHook(repo: string, bin: string) {
  const chunks: string[] = [];
  const code = await runGitHook("pre-commit", [], {
    cwd: repo,
    env: { ...gitTestEnv(), PATH: bin },
    stdin: () => Promise.resolve(""),
    stderr: (text) => {
      chunks.push(text);
    },
  });
  return { code, stderr: chunks.join("") };
}

describe("secret path exclusions", () => {
  it("property: only the literal excluded directory subtree is permitted", () => {
    const directory = fc
      .array(fc.constantFrom(...Array.from("abcdefghijklmnopqrstuvwxyz")), {
        minLength: 2,
        maxLength: 8,
      })
      .map((letters) => `samples/${letters.join("")}`);
    fc.assert(
      fc.property(directory, (path) => {
        for (const target of [
          `${path}/fixture.txt`,
          `${path}-neighbor/fixture.txt`,
        ]) {
          const repo = project({
            "memory-bank/secret-scan-allow.yaml": exclusion(path),
          });
          const before = gitSync(repo, "rev-parse", "HEAD");
          stage(repo, { [target]: `${secret("A1B2C3D4E5F6G7H8")}\n` });
          const result = commit(repo, isolatedPath());
          expect(result.error).toBeUndefined();
          const excluded = target === `${path}/fixture.txt`;
          expect(result.status, result.stderr).toBe(excluded ? 0 : 1);
          if (excluded) {
            expect(result.stderr).not.toContain("aws-access-key-id");
            expect(gitSync(repo, "rev-parse", "HEAD")).not.toBe(before);
          } else {
            expect(result.stderr).toContain(target);
            expect(result.stderr).toContain("aws-access-key-id");
            expect(gitSync(repo, "rev-parse", "HEAD")).toBe(before);
          }
        }
      }),
      { numRuns: 6, seed: 6244, includeErrorInReport: true },
    );
  });

  it("excludes an exact reviewed file while scanning its filename neighbor", () => {
    for (const target of [
      "fixtures/example.txt",
      "fixtures/example.txt.copy",
    ]) {
      const repo = project({
        "memory-bank/secret-scan-allow.yaml": exclusion("fixtures/example.txt"),
      });
      stage(repo, { [target]: `${secret("A1B2C3D4E5F6G7H8")}\n` });
      const result = commit(repo, isolatedPath());
      expect(result.status, result.stderr).toBe(
        target.endsWith(".copy") ? 1 : 0,
      );
      if (target.endsWith(".copy"))
        expect(result.stderr).toContain("aws-access-key-id");
    }
  });

  it("permits the reviewed intentional sample subtree", () => {
    const repo = project({
      "memory-bank/secret-scan-allow.yaml": exclusion(
        "internal/research/secretsamples",
      ),
    });
    stage(repo, {
      "internal/research/secretsamples/example.txt": `${secret("A1B2C3D4E5F6G7H8")}\n`,
    });
    const result = commit(repo, isolatedPath());
    expect(result.status, result.stderr).toBe(0);
    expect(result.stderr).not.toContain("aws-access-key-id");
  });
});

describe("staged secret source hook", () => {
  it("reports the staged path line and rule while keeping the matched value private", async () => {
    const repo = project();
    const value = secret("A1B2C3D4E5F6G7H8");
    stage(repo, { "source.txt": `safe\n${value}\n` });
    const result = await sourceHook(repo, isolatedPath());
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("source.txt");
    expect(result.stderr).toMatch(/source\.txt[^\n]*\b2\b/);
    expect(result.stderr).toContain("aws-access-key-id");
    expect(result.stderr).not.toContain(value);
  });

  it("reads staged content instead of the replacement worktree content", async () => {
    const repo = project();
    stage(repo, { "source.txt": `${secret("A1B2C3D4E5F6G7H8")}\n` });
    writeFiles(repo, { "source.txt": "safe\n" });
    const result = await sourceHook(repo, isolatedPath());
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("aws-access-key-id");
  });

  it("accepts unrelated edits around unchanged secrets", async () => {
    const value = secret("A1B2C3D4E5F6G7H8");
    const repo = project({ "source.txt": `${value}\nold\n` });
    stage(repo, { "source.txt": `${value}\nnew\n` });
    const result = await sourceHook(repo, isolatedPath());
    expect(result.code, result.stderr).toBe(0);
    expect(result.stderr).not.toContain("aws-access-key-id");
  });

  it("scans a neighboring prefix despite an exclusion", async () => {
    const repo = project({
      "memory-bank/secret-scan-allow.yaml": exclusion("samples/allowed"),
    });
    stage(repo, {
      "samples/allowed-neighbor/source.txt": `${secret("A1B2C3D4E5F6G7H8")}\n`,
    });
    const result = await sourceHook(repo, isolatedPath());
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("samples/allowed-neighbor/source.txt");
    expect(result.stderr).toContain("aws-access-key-id");
  });

  it("suppresses external scanner output while refusing its finding", async () => {
    const repo = project();
    stage(repo, { "source.txt": "safe\n" });
    const bin = isolatedPath();
    optionalBinary(bin, "8.24.2", 1, "external-sensitive-value");
    const result = await sourceHook(repo, bin);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("gitleaks");
    expect(result.stderr).not.toContain("external-sensitive-value");
  });

  it.each(["absent", "8.23.0"])(
    "retains own rules with %s optional binary",
    async (version) => {
      const repo = project();
      const bin = isolatedPath();
      if (version !== "absent")
        optionalBinary(bin, version, 0, "unexpected invocation");
      stage(repo, { "source.txt": `${secret("A1B2C3D4E5F6G7H8")}\n` });
      const result = await sourceHook(repo, bin);
      expect(result.code).toBe(1);
      expect(result.stderr).toContain("aws-access-key-id");
      expect(
        result.stderr.split("\n").filter((line) => /gitleaks/i.test(line)),
      ).toHaveLength(1);
    },
  );
});
