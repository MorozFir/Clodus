// EN: `bolt-complete.cjs` and `artifact-validator.cjs` run as subprocesses against a temporary `memory-bank/`.
// RU: `bolt-complete.cjs` и `artifact-validator.cjs` запускаются подпроцессами над временным `memory-bank/`.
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
const STORY = "chunk-markdown-files";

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

function makeBoltProject(boltId: string): string {
  const root = makeTempDir("aidlc-ids-");
  put(
    root,
    `memory-bank/bolts/${boltId}/bolt.md`,
    `---\nid: ${boltId}\nunit: ${UNIT}\nintent: ${INTENT}\nstatus: in-progress\nstories:\n  - ${STORY}\n---\n\n# Bolt\n`,
  );
  put(
    root,
    `memory-bank/intents/${INTENT}/units/${UNIT}/stories/${STORY}.md`,
    `---\nid: ${STORY}\nunit: ${UNIT}\nintent: ${INTENT}\nstatus: draft\nimplemented: false\n---\n\n# Story\n`,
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
  return root;
}

describe("vendored id scripts", () => {
  test("bolt-complete rejects a numeric bolt id with the symbolic format message", () => {
    const ids = ["016", "001", "12345", "001-name", "016-analytics-tracker"];
    for (const id of ids) {
      const root = makeBoltProject("indexer-core-chunking-0a1b2c3d");
      const result = runScript(root, "bolt-complete.cjs", [id]);
      expect(result.status, id).not.toBe(0);
      expect(result.output, id).toContain(
        "{unit-slug}-{bolt-slug}-{intent-hash}",
      );
    }
  });

  test("artifact-validator reports an ordinal intent folder as invalid", () => {
    const names = ["001-name", "016-rag-indexing", "123-x"];
    for (const name of names) {
      const root = makeTempDir("aidlc-ids-");
      put(root, `memory-bank/intents/${name}/requirements.md`, "# R\n");
      const result = runScript(root, "artifact-validator.cjs", []);
      expect(result.status, name).not.toBe(0);
      expect(result.output, name).toContain(name);
    }
  });
});

// EN: Regression tests of existing behavior (they pass before the change).
// RU: Регрессионные тесты существующего поведения (проходят до изменения).
describe("vendored id scripts regression", () => {
  test("bolt-complete completes a bolt with a hashed id", () => {
    const boltId = "indexer-core-chunking-0a1b2c3d";
    const root = makeBoltProject(boltId);
    const result = runScript(root, "bolt-complete.cjs", [boltId]);
    expect(result.status).toBe(0);
    expect(
      readFileSync(join(root, `memory-bank/bolts/${boltId}/bolt.md`), "utf8"),
    ).toMatch(/^status: complete$/m);
  });

  test("bolt-complete completes a bolt with a symbolic id", () => {
    const boltId = "indexer-core-chunking";
    const root = makeBoltProject(boltId);
    const result = runScript(root, "bolt-complete.cjs", [boltId]);
    expect(result.status).toBe(0);
    expect(
      readFileSync(join(root, `memory-bank/bolts/${boltId}/bolt.md`), "utf8"),
    ).toMatch(/^status: complete$/m);
  });

  test("artifact-validator accepts symbolic and hashed folder names", () => {
    const root = makeTempDir("aidlc-ids-");
    put(root, `memory-bank/intents/${INTENT}/requirements.md`, "# R\n");
    put(
      root,
      `memory-bank/intents/${INTENT}/units/${UNIT}/stories/${STORY}.md`,
      "# S\n",
    );
    put(
      root,
      "memory-bank/bolts/indexer-core-chunking-0a1b2c3d/bolt.md",
      "# B\n",
    );
    const result = runScript(root, "artifact-validator.cjs", ["--json"]);
    expect(result.output).not.toMatch(/folder-pattern|file-pattern/);
  });
});
