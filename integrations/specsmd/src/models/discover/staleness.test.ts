import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { emptyProjectRules } from "../config/project.js";
import type { ClientProfile, ProjectRules } from "../config/types.js";
import { runIn } from "../cli/test-helpers.js";
import {
  PERSONAL_REL,
  PROJECT_REL,
  cleanupTempDirs,
  daysBefore,
  makeRoot,
  makeTempDir,
  projectText,
  writeIn,
} from "./test-helpers.js";
import {
  DEFAULT_MAX_AGE_DAYS,
  discoveryWarnings,
  readUnknownModelFailures,
} from "./staleness.js";

afterEach(cleanupTempDirs);

const NOW = Date.UTC(2026, 9, 14, 12, 0, 0);

const TIERS = {
  fast: { models: ["model-a"] },
  standard: { models: ["model-b"] },
  deep: { models: ["model-c"] },
};

function project(options: {
  discoveredAt?: string;
  maxAgeDays?: number;
}): ProjectRules {
  const profile: ClientProfile = {
    tiers: TIERS,
    ...(options.discoveredAt === undefined
      ? {}
      : { discovered_at: options.discoveredAt }),
  };
  return {
    ...emptyProjectRules(),
    default_client: "client-a",
    ...(options.maxAgeDays === undefined
      ? {}
      : { discovery: { max_age_days: options.maxAgeDays } }),
    clients: { "client-a": profile },
  };
}

function record(fields: Record<string, unknown>): string {
  return JSON.stringify({
    ts: "2026-10-01T10:00:00Z",
    stage: "verify.implementer",
    bolt: "alpha",
    client: "client-a",
    ...fields,
  });
}

function runFile(root: string, relative: string, lines: string[]): string {
  const file = join(root, relative);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${lines.join("\n")}\n`);
  return file;
}

// EN: Personal settings without availability lists, so that only the project file decides.
// RU: Персональные настройки без списков доступности, чтобы решал только файл проекта.
function neutralPersonal(root: string): void {
  writeIn(root, PERSONAL_REL, "schema: aidlc-models-local/v1\n");
}

const warningsOf = (stdout: string): string[] =>
  (JSON.parse(stdout) as { warnings: string[] }).warnings;

describe("discovery staleness", () => {
  it("stale discovery names the client and the age", async () => {
    const root = makeTempDir("aidlc-models-stale-");
    const stale = await discoveryWarnings({
      root,
      project: project({ discoveredAt: daysBefore(NOW, 74), maxAgeDays: 30 }),
      client: "client-a",
      now: NOW,
    });
    expect(stale).toEqual(["client client-a: discovery is 74 days old"]);

    const boundary = await discoveryWarnings({
      root,
      project: project({ discoveredAt: daysBefore(NOW, 30), maxAgeDays: 30 }),
      client: "client-a",
      now: NOW,
    });
    expect(boundary).toEqual([]);

    const justOver = await discoveryWarnings({
      root,
      project: project({ discoveredAt: daysBefore(NOW, 31), maxAgeDays: 30 }),
      client: "client-a",
      now: NOW,
    });
    expect(justOver).toEqual(["client client-a: discovery is 31 days old"]);

    const custom = await discoveryWarnings({
      root,
      project: project({ discoveredAt: daysBefore(NOW, 10), maxAgeDays: 7 }),
      client: "client-a",
      now: NOW,
    });
    expect(custom).toEqual(["client client-a: discovery is 10 days old"]);
  });

  it("the default maximum age applies when the project sets none", async () => {
    expect(DEFAULT_MAX_AGE_DAYS).toBe(30);
    const root = makeTempDir("aidlc-models-stale-");
    const old = await discoveryWarnings({
      root,
      project: project({ discoveredAt: daysBefore(NOW, 45) }),
      client: "client-a",
      now: NOW,
    });
    expect(old).toEqual(["client client-a: discovery is 45 days old"]);
    const fresh = await discoveryWarnings({
      root,
      project: project({ discoveredAt: daysBefore(NOW, 29) }),
      client: "client-a",
      now: NOW,
    });
    expect(fresh).toEqual([]);
  });

  it("an invalid or future discovered_at is reported", async () => {
    const root = makeTempDir("aidlc-models-stale-");
    const invalid = await discoveryWarnings({
      root,
      project: project({ discoveredAt: "not-a-date", maxAgeDays: 30 }),
      client: "client-a",
      now: NOW,
    });
    expect(invalid).toEqual([
      "client client-a: discovered_at is not a valid date",
    ]);
    const future = await discoveryWarnings({
      root,
      project: project({ discoveredAt: daysBefore(NOW, -5), maxAgeDays: 30 }),
      client: "client-a",
      now: NOW,
    });
    expect(future).toEqual(["client client-a: discovered_at is in the future"]);
  });

  it("missing discovered_at says discovery has not been run", async () => {
    const root = makeTempDir("aidlc-models-stale-");
    const warnings = await discoveryWarnings({
      root,
      project: project({ maxAgeDays: 30 }),
      client: "client-a",
      now: NOW,
    });
    expect(warnings).toEqual([
      "client client-a: discovery has not been run; run model discovery (model-setup)",
    ]);
    const absent = await discoveryWarnings({
      root,
      project: { ...emptyProjectRules(), default_client: "client-a" },
      client: "client-a",
      now: NOW,
    });
    expect(absent).toEqual([
      "client client-a: discovery has not been run; run model discovery (model-setup)",
    ]);
  });

  it("unknown-model launch failure names the model and suggests model-setup", async () => {
    const root = makeTempDir("aidlc-models-runs-");
    // EN: Run records are later than the discovery time of the client.
    // RU: Записи запусков позже времени discovery клиента.
    const ts = new Date(NOW - 5 * 60_000).toISOString();
    runFile(root, "memory-bank/bolts/alpha/model-runs.jsonl", [
      record({
        ts,
        model: "model-z",
        outcome: "failed",
        failure: "unknown-model",
      }),
      "{ this line is not json",
      record({
        ts,
        model: "model-y",
        outcome: "failed",
        notes: ["unknown-model: not found by the client"],
      }),
      record({ ts, model: "model-w", outcome: "completed" }),
      record({ ts, model: "model-v", outcome: "failed", failure: "timeout" }),
      record({
        ts,
        model: "model-z",
        outcome: "failed",
        failure: "unknown-model",
      }),
      record({
        ts,
        model: "bad id",
        outcome: "failed",
        failure: "unknown-model",
      }),
    ]);
    runFile(root, "memory-bank/intents/beta/model-runs.jsonl", [
      record({
        ts,
        model: "model-u",
        outcome: "failed",
        failure: "unknown-model",
      }),
    ]);
    const failures = await readUnknownModelFailures(root);
    expect(failures.map((item) => item.model).sort()).toEqual([
      "model-u",
      "model-y",
      "model-z",
    ]);
    expect(failures.every((item) => item.client === "client-a")).toBe(true);
    expect(
      failures.every((item) => item.file.endsWith("model-runs.jsonl")),
    ).toBe(true);

    const warnings = await discoveryWarnings({
      root,
      project: project({ discoveredAt: daysBefore(NOW, 1), maxAgeDays: 30 }),
      client: "client-a",
      now: NOW,
    });
    const expected = ["model-u", "model-y", "model-z"].map(
      (model) =>
        `model ${model} (client client-a): launch failed with an unknown model; run model discovery (model-setup)`,
    );
    expect(warnings).toEqual(expected);
  });

  it("run records behind symbolic links are skipped", async () => {
    const root = makeTempDir("aidlc-models-runs-");
    const outside = runFile(makeTempDir("aidlc-models-out-"), "runs.jsonl", [
      record({ model: "model-z", outcome: "failed", failure: "unknown-model" }),
    ]);
    mkdirSync(join(root, "memory-bank", "bolts", "alpha"), { recursive: true });
    symlinkSync(
      outside,
      join(root, "memory-bank/bolts/alpha/model-runs.jsonl"),
    );
    expect(await readUnknownModelFailures(root)).toEqual([]);
    expect(
      await readUnknownModelFailures(makeTempDir("aidlc-models-empty-")),
    ).toEqual([]);
  });

  it("doctor shows the stale discovery warning", async () => {
    const root = makeRoot();
    neutralPersonal(root);
    const now = Date.now();
    writeIn(
      root,
      PROJECT_REL,
      projectText({ discoveredAt: daysBefore(now, 45) }),
    );
    const run = await runIn(root, ["doctor", "--json"]);
    expect(run.code).toBe(0);
    const stale = warningsOf(run.stdout).filter((line) =>
      line.includes("discovery is"),
    );
    expect(stale).toEqual(["client client-a: discovery is 45 days old"]);

    writeIn(
      root,
      PROJECT_REL,
      projectText({ discoveredAt: daysBefore(now, 5), maxAgeDays: 30 }),
    );
    const fresh = await runIn(root, ["doctor", "--json"]);
    expect(warningsOf(fresh.stdout)).toEqual([]);
  });

  it("doctor shows the missing discovery and unknown-model warnings", async () => {
    const root = makeRoot();
    neutralPersonal(root);
    writeIn(root, PROJECT_REL, projectText({ maxAgeDays: 30 }));
    const missing = await runIn(root, ["doctor", "--json"]);
    expect(missing.code).toBe(0);
    expect(warningsOf(missing.stdout)).toContain(
      "client client-a: discovery has not been run; run model discovery (model-setup)",
    );

    writeIn(
      root,
      PROJECT_REL,
      projectText({ discoveredAt: daysBefore(Date.now(), 1), maxAgeDays: 30 }),
    );
    // EN: The run record is later than the discovery time of the client.
    // RU: Запись запуска позже времени discovery клиента.
    const ts = new Date(Date.now() - 5 * 60_000).toISOString();
    runFile(root, "memory-bank/bolts/alpha/model-runs.jsonl", [
      record({
        ts,
        model: "model-z",
        outcome: "failed",
        failure: "unknown-model",
      }),
    ]);
    const unknown = await runIn(root, ["doctor", "--json"]);
    expect(unknown.code).toBe(0);
    expect(warningsOf(unknown.stdout)).toEqual([
      "model model-z (client client-a): launch failed with an unknown model; run model discovery (model-setup)",
    ]);
    const plain = await runIn(root, ["doctor"]);
    expect(plain.code).toBe(0);
    expect(plain.stdout).toContain("model-setup");
  });
});
