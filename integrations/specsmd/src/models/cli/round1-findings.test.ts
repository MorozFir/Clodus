import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  symlinkSync,
} from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  PROJECT_REL,
  assignmentFile,
  boltFile,
  cleanupTempDirs,
  makeRoot,
  makeTempDir,
  parseJson,
  patchIn,
  readIn,
  runIn,
  writeIn,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

interface Row {
  stage: string;
  level: string;
  layer?: string;
}

const warningsOf = (stdout: string): string[] =>
  parseJson(stdout)["warnings"] as string[];

const BOLTS = "memory-bank/bolts";

// EN: Freezes the bolt and rewrites the `bolt` key of its frozen file to another bolt id.
// RU: Замораживает болт и переписывает ключ `bolt` его замороженного файла на идентификатор другого болта.
async function frozenOfOther(root: string, id: string): Promise<string> {
  expect((await runIn(root, ["freeze", "--bolt", id])).code).toBe(0);
  const file = assignmentFile(root, id);
  patchIn(
    root,
    `${BOLTS}/${id}/models/assignment.json`,
    `"bolt": "${id}"`,
    `"bolt": "bolt-other"`,
  );
  return readFileSync(file, "utf8");
}

describe("round 1 findings of the command line", () => {
  it("f-321359990129 freeze refuses an assignment file of another bolt", async () => {
    const root = makeRoot();
    const before = await frozenOfOther(root, "alpha");
    for (const extra of [[], ["--force"]]) {
      const run = await runIn(root, ["freeze", "--bolt", "alpha", ...extra]);
      expect(run.code, extra.join(" ")).toBe(5);
      expect(run.stderr, extra.join(" ")).toContain("assignment.json");
      expect(run.stderr, extra.join(" ")).toContain("bolt");
      expect(run.stderr, extra.join(" ")).toContain("another bolt");
      expect(readFileSync(assignmentFile(root, "alpha"), "utf8")).toBe(before);
    }
  });

  it("f-6660349d84c4 doctor prints warnings on stdout at log level error", async () => {
    const expected =
      "bolt legacy-planned: legacy executor field; use models.pin";
    const byOption = await runIn(makeRoot(), [
      "doctor",
      "--log-level",
      "error",
    ]);
    expect(byOption.code).toBe(0);
    expect(byOption.stdout).toContain("Warnings:");
    expect(byOption.stdout.split("Warnings:")[1]).toContain(expected);
    const byEnv = await runIn(makeRoot(), ["doctor"], {
      AIDLC_LOG_LEVEL: "error",
    });
    expect(byEnv.code).toBe(0);
    expect(byEnv.stdout).toContain("Warnings:");
    expect(byEnv.stdout.split("Warnings:")[1]).toContain(expected);
  });

  it("f-7137f36c4a9d doctor warns about both fields on a bolt of any status", async () => {
    for (const status of ["completed", "draft"]) {
      const root = makeRoot();
      patchIn(
        root,
        `${BOLTS}/both-fields/bolt.md`,
        "status: planned",
        `status: ${status}`,
      );
      const run = await runIn(root, ["doctor", "--json"]);
      expect(run.code, status).toBe(0);
      expect(warningsOf(run.stdout), status).toContain(
        "bolt both-fields: executor ignored, models.pin wins",
      );
    }
  });

  it("f-518524a7410c empty executor of a planned bolt gives no legacy warning", async () => {
    const root = makeRoot();
    patchIn(
      root,
      `${BOLTS}/legacy-planned/bolt.md`,
      "executor: model-c",
      'executor: ""',
    );
    const run = await runIn(root, ["doctor", "--json"]);
    expect(run.code).toBe(0);
    expect(
      warningsOf(run.stdout).filter((item) => item.includes("legacy-planned")),
    ).toEqual([]);
  });

  it("f-27279a3f2d89 unknown risk flag names the option and not the bolt file", async () => {
    const root = makeRoot();
    const before = readFileSync(boltFile(root, "rubric-bolt"), "utf8");
    const run = await runIn(root, [
      "complexity",
      "--bolt",
      "rubric-bolt",
      "--risk",
      "bogus",
    ]);
    expect(run.code).toBe(5);
    expect(run.stderr).toContain("--risk");
    expect(run.stderr).toContain("bogus");
    expect(run.stderr).not.toContain("bolt.md");
    expect(readFileSync(boltFile(root, "rubric-bolt"), "utf8")).toBe(before);
  });

  it("f-5c856f621f01 symlinked bolt directory is refused by every command", async () => {
    const root = makeRoot();
    const outside = makeTempDir("aidlc-models-outside-");
    const target = join(outside, "linked");
    mkdirSync(target);
    writeIn(outside, "linked/bolt.md", readIn(root, `${BOLTS}/alpha/bolt.md`));
    const before = readFileSync(join(target, "bolt.md"), "utf8");
    symlinkSync(target, join(root, BOLTS, "linked"));
    const commands = [
      ["complexity", "--bolt", "linked"],
      ["freeze", "--bolt", "linked"],
      ["freeze", "--bolt", "linked", "--force"],
      ["resolve", "--stage", "master.route", "--bolt", "linked"],
    ];
    for (const argv of commands) {
      const run = await runIn(root, argv);
      expect(run.code, argv.join(" ")).toBe(5);
      expect(run.stderr, argv.join(" ")).toContain(`${BOLTS}/linked`);
    }
    expect(readFileSync(join(target, "bolt.md"), "utf8")).toBe(before);
    expect(readdirSync(target)).toEqual(["bolt.md"]);
  });

  it("f-5c856f621f01 symlinked bolt file is refused by every command", async () => {
    const root = makeRoot();
    const outside = makeTempDir("aidlc-models-outside-");
    writeIn(outside, "bolt.md", readIn(root, `${BOLTS}/alpha/bolt.md`));
    const target = join(outside, "bolt.md");
    const before = readFileSync(target, "utf8");
    mkdirSync(join(root, BOLTS, "linked"));
    symlinkSync(target, join(root, BOLTS, "linked", "bolt.md"));
    const commands = [
      ["complexity", "--bolt", "linked"],
      ["freeze", "--bolt", "linked"],
      ["freeze", "--bolt", "linked", "--force"],
      ["resolve", "--stage", "master.route", "--bolt", "linked"],
    ];
    for (const argv of commands) {
      const run = await runIn(root, argv);
      expect(run.code, argv.join(" ")).toBe(5);
      expect(run.stderr, argv.join(" ")).toContain(`${BOLTS}/linked`);
    }
    expect(readFileSync(target, "utf8")).toBe(before);
    expect(readdirSync(outside)).toEqual(["bolt.md"]);
    expect(existsSync(join(root, BOLTS, "linked", "models"))).toBe(false);
  });

  it("f-61bd8069d5a0 doctor warns about an unparseable discovered_at", async () => {
    const root = makeRoot();
    patchIn(
      root,
      PROJECT_REL,
      "clients:\n  client-a:\n",
      'clients:\n  client-a:\n    discovered_at: "not-a-date"\n',
    );
    const run = await runIn(root, ["doctor", "--json"]);
    expect(run.code).toBe(0);
    expect(warningsOf(run.stdout)).toContain(
      "client client-a: discovered_at is not a valid date",
    );
  });

  it("f-d5e5df8c287c unknown bolt type in freeze names the bolt file", async () => {
    const root = makeRoot();
    patchIn(
      root,
      `${BOLTS}/alpha/bolt.md`,
      "type: tdd-verified-construction-bolt",
      "type: custom-bolt",
    );
    const run = await runIn(root, ["freeze", "--bolt", "alpha"]);
    expect(run.code).toBe(5);
    expect(run.stderr).toContain("unknown bolt type");
    expect(run.stderr).toContain(`${BOLTS}/alpha/bolt.md`);
    expect(existsSync(assignmentFile(root, "alpha"))).toBe(false);
  });

  it("f-d6cca16db7dd unknown bolt type in freeze names the bolt directory file", async () => {
    const root = makeRoot();
    patchIn(
      root,
      `${BOLTS}/rubric-bolt/bolt.md`,
      "type: tdd-verified-construction-bolt",
      "type: no-such-type",
    );
    const run = await runIn(root, [
      "freeze",
      "--bolt",
      "rubric-bolt",
      "--force",
    ]);
    expect(run.code).toBe(5);
    expect(run.stderr).toContain("no-such-type");
    expect(run.stderr).toContain("rubric-bolt/bolt.md");
  });

  it("f-dae8af43b826 models path that is a regular file exits 5 naming the path", async () => {
    const root = makeRoot();
    writeIn(root, `${BOLTS}/alpha/models`, "not a directory");
    const run = await runIn(root, ["freeze", "--bolt", "alpha"]);
    expect(run.code).toBe(5);
    expect(run.stderr).toContain(`${BOLTS}/alpha/models`);
    expect(run.stderr).not.toContain("internal error");
  });

  it("f-35a98a31cad9 doctor reports the full deciding layer in JSON and plain output", async () => {
    const root = makeRoot();
    const json = await runIn(root, ["doctor", "--json"]);
    const rows = parseJson(json.stdout)["rows"] as Row[];
    const plan = rows.find(
      (row) => row.stage === "construction.tdd.plan" && row.level === "low",
    );
    expect(plan?.layer).toMatch(/^tier:project effort:\S+ model:\S+$/);
    const layer = plan?.layer ?? "";
    const plain = await runIn(root, ["doctor"]);
    const line = plain.stdout
      .split("\n")
      .find(
        (item) =>
          item.includes("construction.tdd.plan") && /\blow\b/.test(item),
      );
    expect(line).toContain(layer);
    const other = rows.find(
      (row) => row.stage === "master.route" && row.level === "medium",
    );
    expect(other?.layer).toMatch(/^tier:catalogue effort:\S+ model:\S+$/);
  });
});
