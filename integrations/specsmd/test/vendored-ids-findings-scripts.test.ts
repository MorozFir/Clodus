// EN: Review-finding tests for `bolt-complete.cjs` and `artifact-validator.cjs`.
// RU: Тесты по замечаниям ревью для `bolt-complete.cjs` и `artifact-validator.cjs`.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import {
  REPOSITORY_ROOT,
  cleanupTempDirs,
  makeTempDir,
} from "../src/shared/test-helpers.js";

const SCRIPTS = join(REPOSITORY_ROOT, ".specsmd", "aidlc", "scripts");
const INTENT = "rag-indexing-0a1b2c3d";
const UNIT = "indexer-core";

afterEach(() => {
  cleanupTempDirs();
});

function put(root: string, rel: string, content: string): void {
  const full = join(root, rel);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
}

function runScript(
  cwd: string,
  script: string,
  args: string[],
): { status: number | null; output: string } {
  const result = spawnSync("node", [join(SCRIPTS, script), ...args], {
    cwd,
    encoding: "utf8",
  });
  return { status: result.status, output: result.stdout + result.stderr };
}

function makeLegacyBoltProject(): { root: string; boltFile: string } {
  const root = makeTempDir("aidlc-ids-");
  const boltFile = "memory-bank/bolts/016/bolt.md";
  put(
    root,
    boltFile,
    `---\nid: 016\nunit: ${UNIT}\nintent: ${INTENT}\nstatus: in-progress\nstories:\n  - chunk-markdown-files\n---\n\n# Bolt\n`,
  );
  put(
    root,
    `memory-bank/intents/${INTENT}/units/${UNIT}/stories/chunk-markdown-files.md`,
    `---\nid: chunk-markdown-files\nunit: ${UNIT}\nintent: ${INTENT}\nstatus: draft\nimplemented: false\n---\n\n# Story\n`,
  );
  put(
    root,
    `memory-bank/intents/${INTENT}/units/${UNIT}/unit-brief.md`,
    `---\nunit: ${UNIT}\nintent: ${INTENT}\nstatus: in-progress\n---\n\n# Unit\n`,
  );
  put(
    root,
    `memory-bank/intents/${INTENT}/requirements.md`,
    `---\nintent: ${INTENT}\nstatus: in-progress\n---\n\n# Requirements\n`,
  );
  return { root, boltFile };
}

describe("vendored id scripts findings", () => {
  test("bolt-complete rejects an ordinal id with a trailing path separator", () => {
    for (const id of ["016/", "016//", "001/"]) {
      const { root, boltFile } = makeLegacyBoltProject();
      const result = runScript(root, "bolt-complete.cjs", [id]);
      expect(result.status, id).not.toBe(0);
      expect(result.output, id).toContain(
        "{unit-slug}-{bolt-slug}-{intent-hash}",
      );
      expect(readFileSync(join(root, boltFile), "utf8"), id).toMatch(
        /^status: in-progress$/m,
      );
    }
  });

  test("bolt-complete rejects bolt ids containing path separators", () => {
    for (const id of ["016/..", "../x", "a/b", "016\\x"]) {
      const { root, boltFile } = makeLegacyBoltProject();
      const result = runScript(root, "bolt-complete.cjs", [id]);
      expect(result.status, id).not.toBe(0);
      expect(readFileSync(join(root, boltFile), "utf8"), id).toMatch(
        /^status: in-progress$/m,
      );
    }
  });

  test("artifact-validator reports ordinal bolt, unit and story names as invalid", () => {
    const cases = [
      "memory-bank/bolts/016-x/bolt.md",
      "memory-bank/bolts/016/bolt.md",
      `memory-bank/intents/${INTENT}/units/001-core/unit-brief.md`,
      `memory-bank/intents/${INTENT}/units/${UNIT}/stories/001-login.md`,
    ];
    for (const rel of cases) {
      const root = makeTempDir("aidlc-ids-");
      put(root, `memory-bank/intents/${INTENT}/requirements.md`, "# R\n");
      put(root, rel, "# X\n");
      const result = runScript(root, "artifact-validator.cjs", ["--json"]);
      expect(result.status, rel).not.toBe(0);
      expect(result.output, rel).toMatch(/folder-pattern|file-pattern/);
    }
  });

  test("ordinal guard comments in bolt-complete and artifact-validator are bilingual", () => {
    const files: [string, RegExp][] = [
      ["bolt-complete.cjs", /Ordinal ids/],
      ["artifact-validator.cjs", /Ordinal names/],
    ];
    for (const [file, marker] of files) {
      const lines = readFileSync(join(SCRIPTS, file), "utf8").split("\n");
      const at = lines.findIndex((line) => marker.test(line));
      expect(at, file).toBeGreaterThanOrEqual(0);
      const near = lines.slice(Math.max(0, at - 1), at + 3).join("\n");
      expect(near, file).toMatch(/\/\/.*[А-Яа-яЁё]/);
    }
  });
});
