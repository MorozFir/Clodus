// EN: Repro tests of the round 1 findings (decisions D14, D16, D19, D20, D21, D22) of the discovery bolt.
// RU: Тесты-воспроизведения находок раунда 1 (решения D14, D16, D19, D20, D21, D22) болта обнаружения моделей.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parse } from "yaml";
import {
  CATALOGUE_REL,
  PERSONAL_REL,
  PROJECT_REL,
  SCRIPTS_DIR,
  candidateFile,
  cleanupTempDirs,
  makeLog,
  makeRoot,
  makeTempDir,
  readIn,
  readLog,
  writeIn,
} from "../discover/test-helpers.js";
import { runIn, type CliRun } from "./test-helpers.js";

let clientLog = "";

beforeEach(() => {
  clientLog = makeLog("client.log");
  process.env["FAKE_CLIENT_LOG"] = clientLog;
  process.env["FAKE_LIST_LOG"] = makeLog("list.log");
});

afterEach(() => {
  Reflect.deleteProperty(process.env, "FAKE_CLIENT_LOG");
  Reflect.deleteProperty(process.env, "FAKE_LIST_LOG");
  Reflect.deleteProperty(process.env, "ROUND1_PROBE_TEXT");
  Reflect.deleteProperty(process.env, "ROUND1_PROBE_CODE");
  cleanupTempDirs();
});

const discover = (root: string, args: string[]): Promise<CliRun> =>
  runIn(root, ["discover", ...args]);

const snapshot = (root: string): { project: string; personal: string } => ({
  project: readIn(root, PROJECT_REL),
  personal: readIn(root, PERSONAL_REL),
});

const candidateJson = (ids: string[]): string =>
  candidateFile(
    JSON.stringify({
      schema: "aidlc-models-candidates/v1",
      models: ids.map((id) => ({ id, tier: "fast" })),
    }),
    "c.json",
  );

describe("round 1 findings: input checks", () => {
  it("f-0e66bc094d75 empty --available list exits 5 and writes nothing", async () => {
    for (const value of ["", ",", " , ,"]) {
      const root = makeRoot();
      const before = snapshot(root);
      const run = await discover(root, [
        "--client",
        "client-lines",
        "--personal",
        "--available",
        value,
      ]);
      expect(run.code).toBe(5);
      expect(snapshot(root)).toEqual(before);
    }
  });

  it("f-2ae9d9e3cb0a reserved key ids are rejected with exit 5 before any probe or write", async () => {
    for (const id of ["__proto__", "constructor", "prototype"]) {
      const root = makeRoot();
      const before = snapshot(root);
      const probed = await discover(root, [
        "--client",
        "client-a",
        "--candidates",
        candidateJson(["model-a", id]),
        "--probe",
      ]);
      expect(probed.code).toBe(5);
      expect(readLog(clientLog)).toEqual([]);
      expect(snapshot(root)).toEqual(before);

      const listed = await discover(root, [
        "--client",
        "client-a",
        "--personal",
        "--available",
        `model-a,${id}`,
        "--candidates",
        candidateJson(["model-a"]),
      ]);
      expect(listed.code).toBe(5);
      expect(readLog(clientLog)).toEqual([]);
      expect(snapshot(root)).toEqual(before);
    }
  });
});

describe("round 1 findings: comment-only files", () => {
  it("f-b5e4bf60a8f1 comment-only project file and personal file receive the entry and keep the comments", async () => {
    for (const body of ["# only a comment\n", "# only a comment\n---\n"]) {
      const root = makeRoot();
      writeIn(root, PROJECT_REL, body);
      const run = await discover(root, ["--client", "client-lines"]);
      expect(run.code).toBe(0);
      const text = readIn(root, PROJECT_REL);
      expect(text).toContain("# only a comment");
      const document = parse(text) as {
        schema: string;
        clients: Record<string, unknown>;
      };
      expect(document.schema).toBe("aidlc-models/v1");
      expect(Object.keys(document.clients)).toEqual(["client-lines"]);
    }
    const root = makeRoot();
    writeIn(root, PERSONAL_REL, "# personal note\n");
    const run = await discover(root, [
      "--client",
      "client-lines",
      "--personal",
      "--available",
      "model-a",
    ]);
    expect(run.code).toBe(0);
    const text = readIn(root, PERSONAL_REL);
    expect(text).toContain("# personal note");
    const document = parse(text) as {
      schema: string;
      available_models: string[];
    };
    expect(document.schema).toBe("aidlc-models-local/v1");
    expect(document.available_models).toEqual(["model-a"]);
  });
});

describe("round 1 findings: doctor and concurrency", () => {
  const runs = (lines: object[]): string =>
    `${lines.map((line) => JSON.stringify(line)).join("\n")}\n`;

  it("f-d724d62b5bfc doctor names the client of an unknown-model record and attributes client-less records to the doctor client", async () => {
    const root = makeRoot();
    writeIn(
      root,
      "memory-bank/bolts/alpha/model-runs.jsonl",
      runs([
        {
          ts: "2026-10-01T00:00:00Z",
          client: "client-b",
          model: "model-b1",
          outcome: "failed",
          failure: "unknown-model",
        },
        {
          ts: "2026-10-01T00:00:00Z",
          model: "model-nc",
          outcome: "failed",
          failure: "unknown-model",
        },
      ]),
    );
    const run = await runIn(root, ["doctor", "--json"]);
    const warnings = (JSON.parse(run.stdout) as { warnings: string[] })
      .warnings;
    expect(warnings.filter((item) => item.startsWith("model ")).sort()).toEqual(
      [
        "model model-b1 (client client-b): launch failed with an unknown model; run model discovery (model-setup)",
        "model model-nc (client client-a): launch failed with an unknown model; run model discovery (model-setup)",
      ],
    );
  });

  it("f-d771cfc5ecff two overlapping discover runs for two clients both survive", async () => {
    for (let round = 0; round < 3; round += 1) {
      const root = makeRoot();
      const [first, second] = await Promise.all([
        discover(root, ["--client", "client-lines"]),
        discover(root, ["--client", "client-json"]),
      ]);
      expect(first.code).toBe(0);
      expect(second.code).toBe(0);
      const document = parse(readIn(root, PROJECT_REL)) as {
        clients: Record<string, unknown>;
      };
      expect(Object.keys(document.clients).sort()).toEqual([
        "client-a",
        "client-b",
        "client-json",
        "client-lines",
      ]);
    }
  });
});

describe("round 1 findings: test strength", () => {
  const PROBE_SCRIPT = [
    'process.stdout.write(process.env.ROUND1_PROBE_TEXT ?? "");',
    'process.stderr.write(process.env.ROUND1_PROBE_TEXT ?? "");',
    'process.exit(Number(process.env.ROUND1_PROBE_CODE ?? "0"));',
    "",
  ].join("\n");

  function probeRoot(): string {
    const root = makeRoot();
    const script = join(makeTempDir("aidlc-models-r1-script-"), "probe.mjs");
    writeFileSync(script, PROBE_SCRIPT);
    const catalogue = join(root, CATALOGUE_REL);
    writeFileSync(
      catalogue,
      readFileSync(catalogue, "utf8").replaceAll(
        join(SCRIPTS_DIR, "fake-client.mjs"),
        script,
      ),
    );
    return root;
  }

  async function probeOnce(text: string, code: number): Promise<void> {
    process.env["ROUND1_PROBE_TEXT"] = text;
    process.env["ROUND1_PROBE_CODE"] = String(code);
    const root = probeRoot();
    const file = candidateJson(["model-a", "model-b"]);
    const project = await discover(root, [
      "--client",
      "client-a",
      "--candidates",
      file,
      "--probe",
      "--json",
    ]);
    const personal = await discover(root, [
      "--client",
      "client-a",
      "--candidates",
      file,
      "--probe",
      "--personal",
      "--json",
    ]);
    expect(project.code).toBe(code === 0 ? 0 : 4);
    expect(personal.code).toBe(code === 0 ? 0 : 4);
    const expected = code === 0 ? "ok" : `failed:${String(code)}`;
    const profile = (
      parse(readIn(root, PROJECT_REL)) as {
        clients: Record<string, { models: Record<string, { probe: string }> }>;
      }
    ).clients["client-a"];
    expect(profile?.models["model-a"]?.probe).toBe(expected);
    expect(profile?.models["model-b"]?.probe).toBe(expected);
    for (const output of [
      project.stdout,
      project.stderr,
      personal.stdout,
      personal.stderr,
      readIn(root, PROJECT_REL),
      readIn(root, PERSONAL_REL),
    ]) {
      expect(output).not.toContain(text);
    }
  }

  it("f-c98c21b300a4 probe output text never reaches results, files or command output for any text and exit code (property)", async () => {
    await probeOnce("OUT-account-person-0123456789abcdef", 0);
    await probeOnce("OUT-account-person-0123456789abcdef", 3);
    await fc.assert(
      fc.asyncProperty(
        fc.stringMatching(/^[0-9a-f]{12,40}$/),
        fc.integer({ min: 0, max: 125 }),
        async (hex, code) => {
          await probeOnce(`OUT-${hex}`, code);
        },
      ),
      { numRuns: 10 },
    );
  });

  async function acceptsId(id: string): Promise<void> {
    const root = makeRoot();
    const run = await discover(root, [
      "--client",
      "client-a",
      "--candidates",
      candidateJson([id]),
    ]);
    expect(run.code).toBe(0);
    const document = parse(readIn(root, PROJECT_REL)) as {
      clients: Record<string, { tiers: { fast: unknown } }>;
    };
    expect(document.clients["client-a"]?.tiers.fast).toEqual({ models: [id] });
  }

  it("f-65644ce58576 ids with underscore, slash and leading dot, colon or at-sign are accepted", async () => {
    for (const id of [
      "provider/model_v1",
      "model_a",
      ".hidden",
      ":tag",
      "@scope/model",
      "a/b/c",
    ]) {
      await acceptsId(id);
    }
    const reserved = new Set(["__proto__", "constructor", "prototype"]);
    await fc.assert(
      fc.asyncProperty(
        // EN: Ids starting with a dash are rejected as option-like (finding f-8e6efecf638c, covered by src/models/discover/option-ids.test.ts).
        // RU: Идентификаторы, начинающиеся с дефиса, отклоняются как похожие на опции (finding f-8e6efecf638c, покрыто src/models/discover/option-ids.test.ts).
        fc
          .stringMatching(/^[A-Za-z0-9._:/@-]{1,24}$/)
          .filter((id) => !reserved.has(id) && !id.startsWith("-")),
        async (id) => {
          await acceptsId(id);
        },
      ),
      { numRuns: 20 },
    );
  });
});
