// EN: Repro tests of the round 1 findings (decisions D15, D17, D18, D21) of the discovery bolt.
// RU: Тесты-воспроизведения находок раунда 1 (решения D15, D17, D18, D21) болта обнаружения моделей.
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { parse } from "yaml";
import { emptyProjectRules } from "../config/project.js";
import type { ClientProfile, ProjectRules } from "../config/types.js";
import {
  PROJECT_REL,
  cleanupTempDirs,
  makeRoot,
  makeTempDir,
} from "./test-helpers.js";
import { probeModels, probeValue } from "./probe.js";
import { discoveryWarnings } from "./staleness.js";
import { writePersonalAvailability, writeProjectDiscovery } from "./write.js";

const restore: (() => void)[] = [];

afterEach(() => {
  while (restore.length > 0) {
    restore.pop()?.();
  }
  cleanupTempDirs();
});

const NOW = Date.UTC(2026, 9, 14, 12, 0, 0);
const TIERS = {
  fast: { models: ["model-a"] },
  standard: { models: ["model-b"] },
  deep: { models: ["model-c"] },
};

function projectWith(discovered: Record<string, string>): ProjectRules {
  const clients: Record<string, ClientProfile> = {};
  for (const [name, at] of Object.entries(discovered)) {
    clients[name] = { tiers: TIERS, discovered_at: at };
  }
  return { ...emptyProjectRules(), default_client: "client-a", clients };
}

function runFile(root: string, relative: string, lines: string[]): string {
  const file = join(root, relative);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${lines.join("\n")}\n`);
  return file;
}

const unknownModel = (fields: Record<string, unknown>): string =>
  JSON.stringify({
    stage: "verify.implementer",
    client: "client-a",
    outcome: "failed",
    failure: "unknown-model",
    ...fields,
  });

const isRoot = (): boolean => process.getuid?.() === 0;

describe("round 1 findings: staleness and probe", () => {
  it("f-252524aad60c unknown-model record not later than the discovery of its client is not reported", async () => {
    const root = makeTempDir("aidlc-models-r1-ts-");
    runFile(root, "memory-bank/bolts/alpha/model-runs.jsonl", [
      unknownModel({ model: "model-old", ts: "2026-09-01T00:00:00Z" }),
      unknownModel({ model: "model-equal", ts: "2026-10-01T00:00:00Z" }),
      unknownModel({ model: "model-new", ts: "2026-10-05T00:00:00Z" }),
      unknownModel({ model: "model-nots" }),
      unknownModel({ model: "model-badts", ts: "garbage" }),
    ]);
    const warnings = await discoveryWarnings({
      root,
      project: projectWith({ "client-a": "2026-10-01T00:00:00Z" }),
      client: "client-a",
      now: NOW,
    });
    const suffix =
      "launch failed with an unknown model; run model discovery (model-setup)";
    expect(warnings).toEqual([
      `model model-badts (client client-a): ${suffix}`,
      `model model-new (client client-a): ${suffix}`,
      `model model-nots (client client-a): ${suffix}`,
    ]);
  });

  it("f-5dabfcca150c oversized run file produces a skipped warning with the relative path", async () => {
    const root = makeTempDir("aidlc-models-r1-big-");
    const file = join(root, "memory-bank/bolts/alpha/model-runs.jsonl");
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, Buffer.alloc(8 * 1024 * 1024 + 1, "x"));
    const warnings = await discoveryWarnings({
      root,
      project: projectWith({ "client-a": "2026-10-10T00:00:00Z" }),
      client: "client-a",
      now: NOW,
    });
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatch(
      /^run records memory-bank\/bolts\/alpha\/model-runs\.jsonl skipped: \S.*$/,
    );
  });

  it("f-5dabfcca150c unreadable run file and unreadable directory are named in a warning, missing ones stay silent", async () => {
    const project = projectWith({ "client-a": "2026-10-10T00:00:00Z" });
    const silent = makeTempDir("aidlc-models-r1-missing-");
    mkdirSync(join(silent, "memory-bank/bolts/alpha"), { recursive: true });
    expect(
      await discoveryWarnings({
        root: silent,
        project,
        client: "client-a",
        now: NOW,
      }),
    ).toEqual([]);
    if (isRoot()) {
      return;
    }
    const root = makeTempDir("aidlc-models-r1-perm-");
    const file = runFile(root, "memory-bank/bolts/alpha/model-runs.jsonl", [
      unknownModel({ model: "model-z", ts: "2026-10-12T00:00:00Z" }),
    ]);
    chmodSync(file, 0o000);
    restore.push(() => {
      chmodSync(file, 0o644);
    });
    const fileWarnings = await discoveryWarnings({
      root,
      project,
      client: "client-a",
      now: NOW,
    });
    expect(fileWarnings).toHaveLength(1);
    expect(fileWarnings[0]).toMatch(
      /^run records memory-bank\/bolts\/alpha\/model-runs\.jsonl skipped: \S.*$/,
    );

    const dirRoot = makeTempDir("aidlc-models-r1-dir-");
    const bolts = join(dirRoot, "memory-bank/bolts");
    runFile(dirRoot, "memory-bank/bolts/alpha/model-runs.jsonl", [
      unknownModel({ model: "model-z", ts: "2026-10-12T00:00:00Z" }),
    ]);
    chmodSync(bolts, 0o000);
    restore.push(() => {
      chmodSync(bolts, 0o755);
    });
    const dirWarnings = await discoveryWarnings({
      root: dirRoot,
      project,
      client: "client-a",
      now: NOW,
    });
    expect(dirWarnings).toHaveLength(1);
    expect(dirWarnings[0]).toMatch(
      /^run records memory-bank\/bolts skipped: \S.*$/,
    );
  });

  it("f-8d9dc187a28a a spawn failure other than ENOENT is recorded as failed:spawn-error", async () => {
    const dir = makeTempDir("aidlc-models-r1-spawn-");
    const program = join(dir, "not-executable");
    writeFileSync(program, "#!/bin/sh\nexit 0\n", { mode: 0o644 });
    const [denied] = await probeModels([program, "{model}"], ["model-a"], {
      cwd: dir,
    });
    expect(denied?.status).toBe("failed");
    expect(denied?.reason).toBe("spawn-error");
    expect(denied === undefined ? "" : probeValue(denied)).toBe(
      "failed:spawn-error",
    );
    const [missing] = await probeModels(
      [join(dir, "no-such-program"), "{model}"],
      ["model-a"],
      { cwd: dir },
    );
    expect(missing?.reason).toBe("not-installed");
    expect(missing === undefined ? "" : probeValue(missing)).toBe(
      "failed:not-installed",
    );
  });
});

describe("round 1 findings: serialised writes", () => {
  const profile = (model: string): ClientProfile =>
    ({
      discovered_at: "2026-10-14T12:00:00Z",
      tiers: {
        fast: { models: [model] },
        standard: { unsupported: true },
        deep: { unsupported: true },
      },
    }) as unknown as ClientProfile;
  const options = { knownStages: new Set(["master.route"]) };

  it("f-d771cfc5ecff two overlapping project writes for two clients both survive", async () => {
    for (let round = 0; round < 3; round += 1) {
      const root = makeRoot();
      const file = join(root, PROJECT_REL);
      await Promise.all([
        writeProjectDiscovery(file, "client-lines", profile("m-1"), options),
        writeProjectDiscovery(file, "client-json", profile("m-2"), options),
      ]);
      const document = parse(readFileSync(file, "utf8")) as {
        clients: Record<string, { tiers: { fast: { models: string[] } } }>;
      };
      expect(Object.keys(document.clients).sort()).toEqual([
        "client-a",
        "client-b",
        "client-json",
        "client-lines",
      ]);
      expect(document.clients["client-lines"]?.tiers.fast.models).toEqual([
        "m-1",
      ]);
      expect(document.clients["client-json"]?.tiers.fast.models).toEqual([
        "m-2",
      ]);
    }
  });

  it("f-d771cfc5ecff two overlapping personal writes for two clients both survive", async () => {
    const root = makeRoot();
    const file = join(root, "memory-bank/model-selection.local.yaml");
    const personal = (candidates: string[]) => ({
      candidates,
      available: [],
      unavailable: candidates,
    });
    await Promise.all([
      writePersonalAvailability(file, personal(["m-1"]), options),
      writePersonalAvailability(file, personal(["m-2"]), options),
    ]);
    const document = parse(readFileSync(file, "utf8")) as {
      unavailable_models: string[];
    };
    expect(document.unavailable_models).toEqual(
      expect.arrayContaining(["m-1", "m-2"]),
    );
  });
});
