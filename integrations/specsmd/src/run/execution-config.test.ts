// EN: Tests of `loadExecutionConfig` (runner-plan PC-13): defaults of `memory-bank/execution.yaml`, every key read, and
// EN: exit 5 naming the file and the key for an invalid value or an unknown key.
// RU: Тесты `loadExecutionConfig` (runner-plan PC-13): значения по умолчанию `memory-bank/execution.yaml`, чтение каждого
// RU: ключа и код 5 с именем файла и ключа для неверного значения или неизвестного ключа.
import { afterEach, describe, expect, it } from "vitest";
import { makeTempDir, writeFiles } from "../shared/test-helpers.js";
import { loadExecutionConfig } from "./execution-config.js";
import { cleanupTempDirs } from "./test-helpers.js";

afterEach(cleanupTempDirs);

const FILE = "memory-bank/execution.yaml";

// EN: Extension 2 (D3): `subagent_resume` (boolean, default true) belongs to the key set.
// RU: Расширение 2 (D3): `subagent_resume` (логическое, по умолчанию true) входит в набор ключей.
const DEFAULTS = {
  backend: "auto",
  max_parallel_bolts: 5,
  verifiers_per_bolt: 3,
  max_parallel_refuters: 4,
  min_free_memory_mb: 1024,
  tests: { max_parallel_runs: 1, max_workers: 2 },
  orca_required: {},
  accept_coordinator_prompts: false,
  subagent_resume: true,
  audit_log: "on",
  cost: { warn_usd_per_bolt: 20 },
};

function rootWith(body: string | null): string {
  const root = makeTempDir("aidlc-execution-");
  writeFiles(root, { "memory-bank/.keep": "" });
  if (body !== null) {
    writeFiles(root, { [FILE]: `schema: aidlc-execution/v1\n${body}` });
  }
  return root;
}

// EN: The error of a load that must fail; checks exit 5 and that the message names the file and every given word.
// RU: Ошибка загрузки, которая должна завершиться отказом; проверяет код 5 и что сообщение называет файл и каждое слово.
async function expectConfigError(
  body: string,
  words: readonly string[],
): Promise<void> {
  let caught: unknown = null;
  try {
    await loadExecutionConfig(rootWith(body));
  } catch (error) {
    caught = error;
  }
  expect(caught, "the load must fail").not.toBeNull();
  const error = caught as { exitCode?: unknown; message?: unknown };
  expect(error.exitCode).toBe(5);
  const message = typeof error.message === "string" ? error.message : "";
  expect(message).toContain(FILE);
  for (const word of words) {
    expect(message).toContain(word);
  }
}

describe("loadExecutionConfig", () => {
  it("runner-plan#PC-13 a missing execution.yaml gives every default with backend auto", async () => {
    expect(await loadExecutionConfig(rootWith(null))).toEqual(DEFAULTS);
  });

  it("runner-plan#PC-13 absent keys take their defaults, also inside the tests block", async () => {
    expect(await loadExecutionConfig(rootWith(""))).toEqual(DEFAULTS);
    expect(
      await loadExecutionConfig(
        rootWith("backend: orca\ntests:\n  max_workers: 4\n"),
      ),
    ).toEqual({
      ...DEFAULTS,
      backend: "orca",
      tests: { max_parallel_runs: 1, max_workers: 4 },
    });
  });

  it("runner-plan#PC-13 every key of the file is read", async () => {
    const body = [
      "backend: session",
      "max_parallel_bolts: 2",
      "verifiers_per_bolt: 1",
      "max_parallel_refuters: 6",
      "min_free_memory_mb: 0",
      "tests:",
      "  max_parallel_runs: 3",
      "  max_workers: 8",
      "orca_required:",
      "  core-a-1a2b3c4d: [visible-terminal]",
      "  core-b-1a2b3c4d: [survive-restart, visible-terminal]",
      "accept_coordinator_prompts: true",
      "subagent_resume: false",
      "cost:",
      "  warn_usd_per_bolt: 1.25",
      "",
    ].join("\n");
    let loaded: unknown = null;
    let failure: unknown = null;
    try {
      loaded = await loadExecutionConfig(rootWith(body));
    } catch (error) {
      failure = error;
    }
    expect(failure).toBeNull();
    expect(loaded).toEqual({
      backend: "session",
      max_parallel_bolts: 2,
      verifiers_per_bolt: 1,
      max_parallel_refuters: 6,
      min_free_memory_mb: 0,
      tests: { max_parallel_runs: 3, max_workers: 8 },
      orca_required: {
        "core-a-1a2b3c4d": ["visible-terminal"],
        "core-b-1a2b3c4d": ["survive-restart", "visible-terminal"],
      },
      accept_coordinator_prompts: true,
      subagent_resume: false,
      audit_log: "on",
      cost: { warn_usd_per_bolt: 1.25 },
    });
  });

  it("runner-plan#PC-13 a non-integer max_parallel_bolts exits 5 naming the file and the key", async () => {
    await expectConfigError("max_parallel_bolts: two\n", [
      "max_parallel_bolts",
    ]);
  });

  it("runner-plan#PC-13 a fractional max_parallel_bolts exits 5 naming the file and the key", async () => {
    await expectConfigError("max_parallel_bolts: 2.5\n", [
      "max_parallel_bolts",
    ]);
  });

  it("runner-plan#PC-13 max_parallel_bolts below 1 exits 5 naming the file and the key", async () => {
    await expectConfigError("max_parallel_bolts: 0\n", ["max_parallel_bolts"]);
  });

  it("runner-plan#PC-13 verifiers_per_bolt below 1 exits 5 naming the file and the key", async () => {
    await expectConfigError("verifiers_per_bolt: 0\n", ["verifiers_per_bolt"]);
  });

  it("runner-plan#PC-13 max_parallel_refuters below 1 exits 5 naming the file and the key", async () => {
    await expectConfigError("max_parallel_refuters: 0\n", [
      "max_parallel_refuters",
    ]);
  });

  it("runner-plan#PC-13 a negative min_free_memory_mb exits 5 naming the file and the key", async () => {
    await expectConfigError("min_free_memory_mb: -1\n", ["min_free_memory_mb"]);
  });

  it("runner-plan#PC-13 tests.max_parallel_runs below 1 exits 5 naming the file and the key", async () => {
    await expectConfigError("tests:\n  max_parallel_runs: 0\n", [
      "tests",
      "max_parallel_runs",
    ]);
  });

  it("runner-plan#PC-13 a non-integer tests.max_workers exits 5 naming the file and the key", async () => {
    await expectConfigError("tests:\n  max_workers: many\n", [
      "tests",
      "max_workers",
    ]);
  });

  it("runner-plan#PC-13 an unknown backend exits 5 naming the file and the key", async () => {
    await expectConfigError("backend: fast\n", ["backend"]);
  });

  it("runner-plan#PC-13 an unknown orca requirement exits 5 naming the file and the key", async () => {
    await expectConfigError(
      "orca_required:\n  core-a-1a2b3c4d: [always-on]\n",
      ["orca_required"],
    );
  });

  it("runner-plan#PC-13 a non-boolean accept_coordinator_prompts exits 5 naming the file and the key", async () => {
    await expectConfigError('accept_coordinator_prompts: "yes"\n', [
      "accept_coordinator_prompts",
    ]);
  });

  it("runner-plan#PC-13 an unknown top-level key exits 5 naming the file and the key", async () => {
    await expectConfigError("memory_threshold_mb: 2048\n", [
      "memory_threshold_mb",
    ]);
  });

  it("runner-plan#PC-13 subagent_resume defaults to true when the key is absent", async () => {
    const config = (await loadExecutionConfig(
      rootWith("backend: subagent\n"),
    )) as unknown as Record<string, unknown>;
    expect(config["subagent_resume"]).toBe(true);
    expect(config["backend"]).toBe("subagent");
  });

  it("runner-plan#PC-13 a non-boolean subagent_resume exits 5 naming the file and the key", async () => {
    await expectConfigError("subagent_resume: sometimes\n", [
      "subagent_resume",
    ]);
  });
});
