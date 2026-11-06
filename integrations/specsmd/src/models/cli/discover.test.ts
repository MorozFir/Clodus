import { readFileSync, realpathSync, rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parse } from "yaml";
import {
  CANDIDATE_DIR,
  PERSONAL_REL,
  PROBE_MARKER,
  PROJECT_REL,
  candidateFile,
  cleanupTempDirs,
  existsIn,
  makeLog,
  makeRoot,
  readIn,
  readLog,
  writeIn,
} from "../discover/test-helpers.js";
import { runIn, type CliRun } from "./test-helpers.js";

const VALID = join(CANDIDATE_DIR, "valid.yaml");
const WITH_FAILING = join(CANDIDATE_DIR, "with-failing.yaml");
const TIERED_FOR_LIST = join(CANDIDATE_DIR, "tiered-for-list.yaml");
const NOW = "2026-10-14T12:00:00Z";

// EN: Ids that are never model ids and must never reach an object key; discovery rejects them like other invalid ids.
// RU: Идентификаторы, которые не бывают идентификаторами моделей и не должны становиться ключами объектов; обнаружение отклоняет их как прочие неверные идентификаторы.
const RESERVED_IDS = ["__proto__", "constructor", "prototype"] as const;

let clientLog = "";
let listLog = "";

beforeEach(() => {
  clientLog = makeLog("client.log");
  listLog = makeLog("list.log");
  process.env["FAKE_CLIENT_LOG"] = clientLog;
  process.env["FAKE_LIST_LOG"] = listLog;
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(NOW));
});

afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(process.env, "FAKE_CLIENT_LOG");
  Reflect.deleteProperty(process.env, "FAKE_LIST_LOG");
  cleanupTempDirs();
});

type Json = Record<string, unknown>;

const discover = (root: string, args: string[]): Promise<CliRun> =>
  runIn(root, ["discover", ...args]);

const envelope = (run: CliRun): Json => JSON.parse(run.stdout) as Json;

function clientOf(root: string, client: string, file = PROJECT_REL): Json {
  const document = parse(readIn(root, file)) as {
    clients: Record<string, Json>;
  };
  return document.clients[client] as Json;
}

function snapshot(root: string): { project: string; personal: string } {
  return {
    project: readIn(root, PROJECT_REL),
    personal: readIn(root, PERSONAL_REL),
  };
}

function withoutClients(document: object): Json {
  return Object.fromEntries(
    Object.entries(document).filter(([key]) => key !== "clients"),
  );
}

const candidateRows = (run: CliRun): Json[] =>
  envelope(run)["candidates"] as Json[];

describe("discover command", () => {
  it("list command output becomes the candidates", async () => {
    const root = makeRoot();
    const run = await discover(root, ["--client", "client-lines", "--json"]);
    expect(run.code).toBe(0);
    const result = envelope(run);
    expect(result["client"]).toBe("client-lines");
    expect(result["mode"]).toBe("project");
    expect(result["file"]).toBe(PROJECT_REL);
    expect(result["failed"]).toEqual([]);
    expect(candidateRows(run)).toEqual([
      { id: "model-a", tiers: [], source: "list", probe: "skipped" },
      { id: "model-b", tiers: [], source: "list", probe: "skipped" },
      { id: "model-c", tiers: [], source: "list", probe: "skipped" },
    ]);
    expect(result["notes"]).toEqual(
      expect.arrayContaining(["untiered: model-a", "untiered: model-c"]),
    );
    const calls = readLog(listLog) as { argv: string[]; cwd: string }[];
    expect(calls).toHaveLength(1);
    expect(calls[0]?.argv).toEqual(["lines"]);
    expect(realpathSync(calls[0]?.cwd ?? "")).toBe(realpathSync(root));
    expect(clientOf(root, "client-lines")).toEqual({
      discovered_at: NOW,
      tiers: {
        fast: { unsupported: true },
        standard: { unsupported: true },
        deep: { unsupported: true },
      },
      models: {
        "model-a": { source: "list", probe: "skipped" },
        "model-b": { source: "list", probe: "skipped" },
        "model-c": { source: "list", probe: "skipped" },
      },
    });
  });

  it("list command output as JSON carries tiers and effort", async () => {
    const root = makeRoot();
    const run = await discover(root, ["--client", "client-json", "--json"]);
    expect(run.code).toBe(0);
    expect(candidateRows(run)).toEqual([
      { id: "model-a", tiers: ["fast"], source: "list", probe: "skipped" },
      { id: "model-b", tiers: [], source: "list", probe: "skipped" },
    ]);
    expect(clientOf(root, "client-json")).toEqual({
      discovered_at: NOW,
      tiers: {
        fast: { models: ["model-a"] },
        standard: { unsupported: true },
        deep: { unsupported: true },
      },
      effort: { low: "low" },
      models: {
        "model-a": { source: "list", probe: "skipped", effort: ["low"] },
        "model-b": { source: "list", probe: "skipped" },
      },
    });
  });

  it("a candidate file supplies tiers of listed models and unlisted ids are dropped", async () => {
    const root = makeRoot();
    const run = await discover(root, [
      "--client",
      "client-lines",
      "--candidates",
      TIERED_FOR_LIST,
      "--json",
    ]);
    expect(run.code).toBe(0);
    expect(candidateRows(run).map((row) => row["id"])).toEqual([
      "model-a",
      "model-b",
      "model-c",
    ]);
    expect(envelope(run)["notes"]).toEqual(
      expect.arrayContaining([
        "not listed: model-unlisted",
        "untiered: model-c",
      ]),
    );
    const profile = clientOf(root, "client-lines");
    expect(profile["tiers"]).toEqual({
      fast: { models: ["model-a"] },
      standard: { models: ["model-b"] },
      deep: { unsupported: true },
    });
    expect(Object.keys(profile["models"] as Json)).toEqual([
      "model-a",
      "model-b",
      "model-c",
    ]);
  });

  it("failing list command exits 5 naming the command and writes nothing", async () => {
    const root = makeRoot();
    const before = snapshot(root);
    const run = await discover(root, ["--client", "client-bad"]);
    expect(run.code).toBe(5);
    expect(run.stderr).toContain("fake-list.mjs");
    expect(run.stderr).not.toContain("NotImplementedError");
    expect(snapshot(root)).toEqual(before);
  });

  it("candidate file writes the client profile and keeps other keys", async () => {
    const root = makeRoot();
    writeIn(root, "work/valid.yaml", readFileSync(VALID, "utf8"));
    const before = snapshot(root);
    const run = await discover(root, [
      "--client",
      "client-a",
      "--candidates",
      "work/valid.yaml",
      "--json",
    ]);
    expect(run.code).toBe(0);
    expect(envelope(run)["ok"]).toBe(true);
    expect(candidateRows(run)).toEqual([
      { id: "model-a", tiers: ["fast"], source: "docs", probe: "skipped" },
      { id: "model-b", tiers: ["standard"], source: "docs", probe: "skipped" },
      {
        id: "model-c",
        tiers: ["standard", "deep"],
        source: "docs",
        probe: "skipped",
      },
    ]);
    const after = readIn(root, PROJECT_REL);
    const parsedBefore = parse(before.project) as {
      clients: Record<string, Json>;
    };
    const parsedAfter = parse(after) as { clients: Record<string, Json> };
    expect(parsedAfter.clients["client-a"]).toEqual({
      discovered_at: NOW,
      tiers: {
        fast: { models: ["model-a"] },
        standard: { models: ["model-b", "model-c"] },
        deep: { models: ["model-c"] },
      },
      effort: { low: "l", medium: "m", high: "h", max: "x" },
      models: {
        "model-a": { source: "docs", probe: "skipped", effort: ["low"] },
        "model-b": {
          source: "docs",
          probe: "skipped",
          effort: ["low", "medium", "high"],
        },
        "model-c": {
          source: "docs",
          probe: "skipped",
          effort: ["medium", "high", "max"],
        },
      },
    });
    expect(parsedAfter.clients["client-b"]).toEqual(
      parsedBefore.clients["client-b"],
    );
    expect(withoutClients(parsedAfter)).toEqual(withoutClients(parsedBefore));
    expect(after).toContain("# EN: Fixture project rules with a comment");
    expect(after).toContain(
      "# EN: A second client that discovery of client-a must not touch.",
    );
    expect(after.slice(0, after.indexOf("clients:"))).toBe(
      before.project.slice(0, before.project.indexOf("clients:")),
    );
    expect(readIn(root, PERSONAL_REL)).toBe(before.personal);
  });

  it("plain output lists the candidates and the written file", async () => {
    const root = makeRoot();
    const run = await discover(root, [
      "--client",
      "client-a",
      "--candidates",
      VALID,
    ]);
    expect(run.code).toBe(0);
    const lines = run.stdout.split("\n");
    for (const id of ["model-a", "model-b", "model-c"]) {
      const line = lines.find((item) => item.startsWith(id));
      expect(line, id).toBeDefined();
      expect(line, id).toContain("docs");
      expect(line, id).toContain("skipped");
    }
    expect(run.stdout).toContain(PROJECT_REL);
  });

  it("a symbolic link at the project file is refused", async () => {
    const root = makeRoot();
    writeIn(root, "real.yaml", readIn(root, PROJECT_REL));
    rmSync(join(root, PROJECT_REL));
    symlinkSync(join(root, "real.yaml"), join(root, PROJECT_REL));
    const before = readIn(root, "real.yaml");
    const run = await discover(root, [
      "--client",
      "client-a",
      "--candidates",
      VALID,
    ]);
    expect(run.code).toBe(5);
    expect(readIn(root, "real.yaml")).toBe(before);
  });

  it("invalid id or tier exits 5 and writes nothing", async () => {
    const root = makeRoot();
    const before = snapshot(root);
    const header = "schema: aidlc-models-candidates/v1\nmodels:\n";
    const cases: [string, string][] = [
      ["id with a space", `${header}  - { id: "model a", tier: fast }\n`],
      [
        "id with a shell character",
        `${header}  - { id: "model;a", tier: fast }\n`,
      ],
      [
        "id of one bad entry among good ones",
        `${header}  - { id: model-a, tier: fast }\n  - { id: "bad id", tier: deep }\n`,
      ],
      ["tier outside the scale", `${header}  - { id: model-a, tier: ultra }\n`],
      ["tier of another case", `${header}  - { id: model-a, tier: Fast }\n`],
      [
        "effort outside the scale",
        `${header}  - { id: model-a, tier: fast, effort: [extreme] }\n`,
      ],
    ];
    for (const [label, text] of cases) {
      const file = candidateFile(text, "bad-candidates.yaml");
      for (const extra of [[], ["--probe"]]) {
        const run = await discover(root, [
          "--client",
          "client-a",
          "--candidates",
          file,
          ...extra,
        ]);
        expect(run.code, label).toBe(5);
        expect(run.stderr, label).toContain("bad-candidates.yaml");
        expect(run.stderr, label).not.toContain("NotImplementedError");
        expect(snapshot(root), label).toEqual(before);
      }
    }
    expect(readLog(clientLog)).toEqual([]);
  });

  it("no list command and no candidate file exits 5 with a model-setup hint", async () => {
    const root = makeRoot();
    const before = snapshot(root);
    const run = await discover(root, ["--client", "client-b"]);
    expect(run.code).toBe(5);
    expect(run.stderr).toContain("client-b");
    expect(run.stderr).toContain("model-setup");
    expect(snapshot(root)).toEqual(before);

    const unknown = await discover(root, [
      "--client",
      "client-zzz",
      "--candidates",
      VALID,
    ]);
    expect(unknown.code).toBe(5);
    expect(unknown.stderr).toContain("client-zzz");
    expect(snapshot(root)).toEqual(before);
  });

  it("a duplicate and a two-tier model are written once and in both tiers", async () => {
    const root = makeRoot();
    const file = candidateFile(
      [
        "schema: aidlc-models-candidates/v1",
        "models:",
        "  - { id: model-a, tier: fast }",
        "  - { id: model-a, tier: fast }",
        "  - { id: model-a, tier: deep }",
        "  - { id: model-b, tier: standard }",
        "",
      ].join("\n"),
    );
    const run = await discover(root, [
      "--client",
      "client-a",
      "--candidates",
      file,
      "--json",
    ]);
    expect(run.code).toBe(0);
    expect(envelope(run)["notes"]).toEqual(["duplicate: model-a"]);
    expect(clientOf(root, "client-a")["tiers"]).toEqual({
      fast: { models: ["model-a"] },
      standard: { models: ["model-b"] },
      deep: { models: ["model-a"] },
    });
  });

  it("without --probe no client call is made and probe is skipped", async () => {
    const root = makeRoot();
    const run = await discover(root, [
      "--client",
      "client-a",
      "--candidates",
      VALID,
      "--json",
    ]);
    expect(run.code).toBe(0);
    expect(readLog(clientLog)).toEqual([]);
    expect(candidateRows(run).every((row) => row["probe"] === "skipped")).toBe(
      true,
    );
    const models = clientOf(root, "client-a")["models"] as Record<string, Json>;
    expect(Object.values(models).map((entry) => entry["probe"])).toEqual([
      "skipped",
      "skipped",
      "skipped",
    ]);
  });

  it("probe results are recorded with exit codes", async () => {
    const root = makeRoot();
    const run = await discover(root, [
      "--client",
      "client-a",
      "--candidates",
      VALID,
      "--probe",
      "--json",
    ]);
    expect(run.code).toBe(0);
    expect(readLog(clientLog)).toEqual([
      ["--model", "model-a"],
      ["--model", "model-b"],
      ["--model", "model-c"],
    ]);
    expect(candidateRows(run).map((row) => row["probe"])).toEqual([
      "ok",
      "ok",
      "ok",
    ]);
    const models = clientOf(root, "client-a")["models"] as Record<string, Json>;
    expect(Object.values(models).map((entry) => entry["probe"])).toEqual([
      "ok",
      "ok",
      "ok",
    ]);

    const failing = makeRoot();
    const failed = await discover(failing, [
      "--client",
      "client-a",
      "--candidates",
      WITH_FAILING,
      "--probe",
      "--json",
    ]);
    expect(failed.code).toBe(4);
    const written = clientOf(failing, "client-a")["models"] as Record<
      string,
      Json
    >;
    expect(written["model-a"]?.["probe"]).toBe("ok");
    expect(written["model-fail"]?.["probe"]).toBe("failed:3");
  });

  it("probe without a probe command exits 5 and writes nothing", async () => {
    const root = makeRoot();
    const before = snapshot(root);
    const run = await discover(root, ["--client", "client-json", "--probe"]);
    expect(run.code).toBe(5);
    expect(run.stderr).toContain("probe");
    expect(snapshot(root)).toEqual(before);
    expect(readLog(clientLog)).toEqual([]);
  });

  it("failed probes exit 4 and are listed", async () => {
    const root = makeRoot();
    const run = await discover(root, [
      "--client",
      "client-a",
      "--candidates",
      WITH_FAILING,
      "--probe",
      "--json",
    ]);
    expect(run.code).toBe(4);
    const result = envelope(run);
    expect(result["ok"]).toBe(false);
    expect(result["exit_code"]).toBe(4);
    expect(result["failed"]).toEqual(["model-fail", "model-fail-two"]);
    expect(candidateRows(run).map((row) => row["probe"])).toEqual([
      "ok",
      "failed:3",
      "failed:3",
    ]);
    const profile = clientOf(root, "client-a");
    expect(profile["discovered_at"]).toBe(NOW);
    expect(profile["tiers"]).toEqual({
      fast: { models: ["model-a"] },
      standard: { models: ["model-fail"] },
      deep: { models: ["model-fail-two"] },
    });

    const plainRoot = makeRoot();
    const plain = await discover(plainRoot, [
      "--client",
      "client-a",
      "--candidates",
      WITH_FAILING,
      "--probe",
    ]);
    expect(plain.code).toBe(4);
    const failedLine = plain.stdout
      .split("\n")
      .find((line) => line.startsWith("failed:"));
    expect(failedLine).toContain("model-fail");
    expect(failedLine).toContain("model-fail-two");
    expect(failedLine).not.toContain("model-a ");
  });

  it("written files and stdout contain no probe output", async () => {
    for (const extra of [[], ["--personal"]]) {
      for (const json of [[], ["--json"]]) {
        const root = makeRoot();
        const run = await discover(root, [
          "--client",
          "client-a",
          "--candidates",
          WITH_FAILING,
          "--probe",
          ...extra,
          ...json,
        ]);
        expect(run.code).toBe(4);
        expect(run.stdout).toContain("model-fail");
        for (const text of [
          run.stdout,
          run.stderr,
          readIn(root, PROJECT_REL),
          readIn(root, PERSONAL_REL),
        ]) {
          expect(text).not.toContain(PROBE_MARKER);
          expect(text).not.toContain("person@example.invalid");
        }
      }
    }
  });

  it("missing client binary fails every probe as not-installed", async () => {
    const root = makeRoot();
    const run = await discover(root, [
      "--client",
      "client-missing",
      "--candidates",
      TIERED_FOR_LIST,
      "--probe",
      "--json",
    ]);
    expect(run.code).toBe(4);
    expect(envelope(run)["failed"]).toEqual([
      "model-a",
      "model-b",
      "model-unlisted",
    ]);
    expect(candidateRows(run).map((row) => row["probe"])).toEqual([
      "failed:not-installed",
      "failed:not-installed",
      "failed:not-installed",
    ]);
    const models = clientOf(root, "client-missing")["models"] as Record<
      string,
      Json
    >;
    expect(Object.values(models).map((entry) => entry["probe"])).toEqual([
      "failed:not-installed",
      "failed:not-installed",
      "failed:not-installed",
    ]);
  });

  it("personal probe updates the availability lists and keeps other keys", async () => {
    const root = makeRoot();
    const before = snapshot(root);
    const run = await discover(root, [
      "--client",
      "client-a",
      "--candidates",
      WITH_FAILING,
      "--probe",
      "--personal",
      "--json",
    ]);
    expect(run.code).toBe(4);
    const result = envelope(run);
    expect(result["mode"]).toBe("personal");
    expect(result["file"]).toBe(PERSONAL_REL);
    expect(result["failed"]).toEqual(["model-fail", "model-fail-two"]);
    const after = readIn(root, PERSONAL_REL);
    expect(parse(after)).toEqual({
      schema: "aidlc-models-local/v1",
      client: "client-a",
      available_models: ["model-a", "old-model-a"],
      unavailable_models: ["model-fail", "model-fail-two", "old-model-b"],
      stages: { "master.route": { tier: "standard" } },
    });
    expect(after).toContain(
      "# EN: Fixture personal settings with availability lists",
    );
    expect(readIn(root, PROJECT_REL)).toBe(before.project);

    const allOk = makeRoot();
    const ok = await discover(allOk, [
      "--client",
      "client-a",
      "--candidates",
      VALID,
      "--probe",
      "--personal",
    ]);
    expect(ok.code).toBe(0);
    const lists = parse(readIn(allOk, PERSONAL_REL)) as Json;
    expect(lists["available_models"]).toEqual([
      "model-a",
      "model-b",
      "model-c",
      "old-model-a",
    ]);
    expect(lists["unavailable_models"]).toEqual(["old-model-b"]);
  });

  it("personal available list updates the lists without a client call", async () => {
    const root = makeRoot();
    const run = await discover(root, [
      "--client",
      "client-a",
      "--candidates",
      VALID,
      "--personal",
      "--available",
      "model-a,model-b",
      "--json",
    ]);
    expect(run.code).toBe(0);
    expect(readLog(clientLog)).toEqual([]);
    const lists = parse(readIn(root, PERSONAL_REL)) as Json;
    expect(lists["available_models"]).toEqual([
      "model-a",
      "model-b",
      "old-model-a",
    ]);
    expect(lists["unavailable_models"]).toEqual(["model-c", "old-model-b"]);
    expect(lists["client"]).toBe("client-a");

    const invalid = await discover(root, [
      "--client",
      "client-a",
      "--candidates",
      VALID,
      "--personal",
      "--available",
      "model-a,bad id",
    ]);
    expect(invalid.code).toBe(5);
  });

  it("personal without probe or available list exits 5", async () => {
    const root = makeRoot();
    const before = snapshot(root);
    const run = await discover(root, [
      "--client",
      "client-a",
      "--candidates",
      VALID,
      "--personal",
    ]);
    expect(run.code).toBe(5);
    expect(run.stderr).toContain("--probe");
    expect(run.stderr).toContain("--available");
    expect(snapshot(root)).toEqual(before);

    const both = await discover(root, [
      "--client",
      "client-a",
      "--candidates",
      VALID,
      "--personal",
      "--probe",
      "--available",
      "model-a",
    ]);
    expect(both.code).toBe(5);
    expect(snapshot(root)).toEqual(before);
    expect(readLog(clientLog)).toEqual([]);
  });

  it("missing local file is created with the local schema", async () => {
    const root = makeRoot();
    rmSync(join(root, PERSONAL_REL));
    expect(existsIn(root, PERSONAL_REL)).toBe(false);
    const run = await discover(root, [
      "--client",
      "client-a",
      "--candidates",
      VALID,
      "--probe",
      "--personal",
    ]);
    expect(run.code).toBe(0);
    expect(parse(readIn(root, PERSONAL_REL))).toEqual({
      schema: "aidlc-models-local/v1",
      available_models: ["model-a", "model-b", "model-c"],
      unavailable_models: [],
    });
    const doctor = await runIn(root, ["doctor"]);
    expect(doctor.code).not.toBe(5);
  });

  it.each(RESERVED_IDS)(
    "reserved candidate id %s from a candidate file is rejected with exit 5 and no file is written",
    async (id) => {
      const root = makeRoot();
      const before = snapshot(root);
      const run = await discover(root, [
        "--client",
        "client-a",
        "--candidates",
        candidateFile(
          JSON.stringify({
            schema: "aidlc-models-candidates/v1",
            models: [{ id, tier: "fast" }],
          }),
          "c.json",
        ),
      ]);
      expect(run.code).toBe(5);
      // EN: The message names the id, as for other invalid ids.
      // RU: Сообщение называет идентификатор, как у прочих неверных идентификаторов.
      expect(run.stderr).toContain(id);
      expect(snapshot(root)).toEqual(before);
    },
  );

  it.each(RESERVED_IDS)(
    "reserved candidate id %s next to a valid id rejects the whole run",
    async (id) => {
      const root = makeRoot();
      const before = snapshot(root);
      const run = await discover(root, [
        "--client",
        "client-a",
        "--candidates",
        candidateFile(
          JSON.stringify({
            schema: "aidlc-models-candidates/v1",
            models: [
              { id: "model-a", tier: "fast" },
              { id, tier: "standard" },
            ],
          }),
          "c.json",
        ),
      ]);
      expect(run.code).toBe(5);
      expect(run.stderr).toContain(id);
      expect(snapshot(root)).toEqual(before);
    },
  );

  it("any candidate id is rejected exactly when it fails the id pattern (property)", async () => {
    const root = makeRoot();
    const before = snapshot(root);
    const bad = await discover(root, [
      "--client",
      "client-a",
      "--candidates",
      candidateFile(
        '{"schema":"aidlc-models-candidates/v1","models":[{"id":"a b","tier":"fast"}]}',
        "c.json",
      ),
    ]);
    expect(bad.code).toBe(5);
    expect(snapshot(root)).toEqual(before);
    const ids = fc.oneof(
      fc.stringMatching(/^[A-Za-z0-9][A-Za-z0-9.:@-]{0,20}$/),
      fc.string({ minLength: 1, maxLength: 10 }),
    );
    await fc.assert(
      fc.asyncProperty(ids, async (id) => {
        const iterationRoot = makeRoot();
        const original = snapshot(iterationRoot);
        const file = candidateFile(
          JSON.stringify({
            schema: "aidlc-models-candidates/v1",
            models: [{ id, tier: "fast" }],
          }),
          "c.json",
        );
        const run = await discover(iterationRoot, [
          "--client",
          "client-a",
          "--candidates",
          file,
        ]);
        // EN: Ids starting with a dash are rejected as option-like (finding f-8e6efecf638c), so they take the exit-5 branch.
        // RU: Идентификаторы, начинающиеся с дефиса, отклоняются как похожие на опции (finding f-8e6efecf638c), поэтому идут по ветке кода 5.
        // EN: Reserved ids are rejected too; example tests with fixed inputs cover them, not the seed.
        // RU: Зарезервированные идентификаторы тоже отклоняются; их покрывают примеры с фиксированными входами, а не зерно.
        if (
          /^[A-Za-z0-9._:/@-]+$/.test(id) &&
          !id.startsWith("-") &&
          !(RESERVED_IDS as readonly string[]).includes(id)
        ) {
          expect(run.code).toBe(0);
          const tiers = clientOf(iterationRoot, "client-a")["tiers"] as Record<
            string,
            Json
          >;
          expect(tiers["fast"]).toEqual({ models: [id] });
        } else {
          expect(run.code).toBe(5);
          expect(snapshot(iterationRoot)).toEqual(original);
        }
      }),
      { numRuns: 25 },
    );
  });

  it("keys other than the client entry are unchanged for any extra project keys (property)", async () => {
    const root = makeRoot();
    const first = await discover(root, [
      "--client",
      "client-a",
      "--candidates",
      VALID,
    ]);
    expect(first.code).toBe(0);
    const extras = fc.record({
      forbidden: fc.uniqueArray(fc.stringMatching(/^[a-z][a-z0-9-]{0,10}$/), {
        maxLength: 4,
      }),
      days: fc.integer({ min: 1, max: 400 }),
      onUnavailable: fc.constantFrom("nearest-higher", "nearest-lower", "fail"),
    });
    await fc.assert(
      fc.asyncProperty(extras, async (extra) => {
        const iterationRoot = makeRoot();
        const text = [
          "# EN: property fixture",
          "# RU: фикстура свойства",
          "schema: aidlc-models/v1",
          "default_client: client-a",
          `on_unavailable: ${extra.onUnavailable}`,
          "discovery:",
          `  max_age_days: ${String(extra.days)}`,
          "constraints:",
          `  forbidden_models: ${JSON.stringify(extra.forbidden)}`,
          "clients:",
          "  client-b:",
          "    tiers:",
          "      fast: { models: [other-model-a] }",
          "      standard: { models: [other-model-b] }",
          "      deep: { unsupported: true }",
          "",
        ].join("\n");
        writeIn(iterationRoot, PROJECT_REL, text);
        const run = await discover(iterationRoot, [
          "--client",
          "client-a",
          "--candidates",
          VALID,
        ]);
        expect(run.code).toBe(0);
        const before = parse(text) as { clients: Record<string, unknown> };
        const after = parse(readIn(iterationRoot, PROJECT_REL)) as {
          clients: Record<string, unknown>;
        };
        expect(withoutClients(after)).toEqual(withoutClients(before));
        expect(after.clients["client-b"]).toEqual(before.clients["client-b"]);
        expect(Object.keys(after.clients).sort()).toEqual([
          "client-a",
          "client-b",
        ]);
        expect(readIn(iterationRoot, PROJECT_REL)).toContain(
          "# RU: фикстура свойства",
        );
      }),
      { numRuns: 20 },
    );
  });
});
