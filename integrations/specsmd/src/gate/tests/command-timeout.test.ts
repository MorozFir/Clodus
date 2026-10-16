// EN: Tests of the command timeout resolution (configurable-gate-command-timeout AC-2, AC-3, AC-5, AC-6).
// RU: Тесты определения таймаута команд (configurable-gate-command-timeout AC-2, AC-3, AC-5, AC-6).
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  makeTempDir,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  COMMAND_TIMEOUT_ENV,
  DEFAULT_COMMAND_TIMEOUT_MS,
  resolveCommandTimeout,
} from "./command-timeout.js";
import { ConfigError } from "./config.js";

afterEach(cleanupTempDirs);

const BOLT_FILE = "memory-bank/bolts/b/bolt.md";

function fixture(options: { project?: string; bolt?: string }): {
  root: string;
  boltFile: string;
} {
  const root = makeTempDir();
  writeFiles(root, {
    "memory-bank/verification.yaml": `schema: aidlc-verification/v1\n${options.project ?? ""}`,
    [BOLT_FILE]: `---\nid: b\n${options.bolt ?? ""}---\n\n# Bolt\n`,
  });
  return { root, boltFile: join(root, BOLT_FILE) };
}

describe("resolveCommandTimeout", () => {
  it("configurable-gate-command-timeout AC-6 uses 120000 ms without key and variable", async () => {
    const { root, boltFile } = fixture({});
    expect(DEFAULT_COMMAND_TIMEOUT_MS).toBe(120_000);
    await expect(
      resolveCommandTimeout({ root, boltFile, env: {} }),
    ).resolves.toBe(120_000);
  });

  it("reads timeouts.command_ms of the project file", async () => {
    const { root, boltFile } = fixture({
      project: "timeouts:\n  command_ms: 5000\n",
    });
    await expect(
      resolveCommandTimeout({ root, boltFile, env: {} }),
    ).resolves.toBe(5000);
  });

  it("configurable-gate-command-timeout AC-3 lets the bolt override win over the project file", async () => {
    const { root, boltFile } = fixture({
      project: "timeouts:\n  command_ms: 5000\n",
      bolt: "verification:\n  timeouts:\n    command_ms: 200\n",
    });
    await expect(
      resolveCommandTimeout({ root, boltFile, env: {} }),
    ).resolves.toBe(200);
  });

  it("configurable-gate-command-timeout AC-2 AC-3 lets the environment win over bolt and project", async () => {
    const { root, boltFile } = fixture({
      project: "timeouts:\n  command_ms: 5000\n",
      bolt: "verification:\n  timeouts:\n    command_ms: 300\n",
    });
    await expect(
      resolveCommandTimeout({
        root,
        boltFile,
        env: { [COMMAND_TIMEOUT_ENV]: "200" },
      }),
    ).resolves.toBe(200);
  });

  it("ignores an empty environment value", async () => {
    const { root, boltFile } = fixture({
      project: "timeouts:\n  command_ms: 5000\n",
    });
    await expect(
      resolveCommandTimeout({
        root,
        boltFile,
        env: { [COMMAND_TIMEOUT_ENV]: "" },
      }),
    ).resolves.toBe(5000);
  });

  it.each(["0", "-1", "1.5", '"x"', "true"])(
    "configurable-gate-command-timeout AC-5 rejects timeouts.command_ms %s naming the key",
    async (value) => {
      const { root, boltFile } = fixture({
        project: `timeouts:\n  command_ms: ${value}\n`,
      });
      const promise = resolveCommandTimeout({ root, boltFile, env: {} });
      await expect(promise).rejects.toBeInstanceOf(ConfigError);
      await expect(promise).rejects.toThrow(/timeouts\.command_ms/);
    },
  );

  it("configurable-gate-command-timeout AC-5 rejects an invalid bolt value naming the key", async () => {
    const { root, boltFile } = fixture({
      bolt: "verification:\n  timeouts:\n    command_ms: -5\n",
    });
    await expect(
      resolveCommandTimeout({ root, boltFile, env: {} }),
    ).rejects.toThrow(/verification\.timeouts\.command_ms/);
  });

  it("rejects timeouts that is not a mapping", async () => {
    const { root, boltFile } = fixture({ project: "timeouts: 5\n" });
    await expect(
      resolveCommandTimeout({ root, boltFile, env: {} }),
    ).rejects.toThrow(/timeouts must be a mapping/);
  });

  it.each(["abc", "-1", "0", "1.5", "1e3"])(
    "configurable-gate-command-timeout AC-5 rejects %s in the environment naming the variable",
    async (value) => {
      const { root, boltFile } = fixture({});
      const promise = resolveCommandTimeout({
        root,
        boltFile,
        env: { [COMMAND_TIMEOUT_ENV]: value },
      });
      await expect(promise).rejects.toBeInstanceOf(ConfigError);
      await expect(promise).rejects.toThrow(COMMAND_TIMEOUT_ENV);
    },
  );
});
