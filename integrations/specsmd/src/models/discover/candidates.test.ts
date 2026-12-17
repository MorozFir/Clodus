import { afterEach, describe, expect, it, vi } from "vitest";
import { exec, execOk } from "../../shared/exec.js";
import {
  CANDIDATE_DIR,
  FAKE_LIST,
  candidateFile,
  cleanupTempDirs,
  makeRoot,
} from "./test-helpers.js";
import {
  CANDIDATES_SCHEMA,
  LIST_TIMEOUT_MS,
  listCandidates,
  mergeCandidates,
  parseCandidateFile,
  parseListOutput,
} from "./candidates.js";
import type { CandidateSet } from "./types.js";
import { join } from "node:path";

// EN: The real runner stays in place; the wrappers only record the calls.
// RU: Настоящий запуск подпроцессов сохраняется; обертки только записывают вызовы.
vi.mock("../../shared/exec.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../shared/exec.js")>();
  return {
    ...actual,
    exec: vi.fn(actual.exec),
    execOk: vi.fn(actual.execOk),
  };
});

afterEach(() => {
  cleanupTempDirs();
  vi.mocked(exec).mockClear();
  vi.mocked(execOk).mockClear();
});

const ids = (set: CandidateSet): string[] => set.candidates.map((c) => c.id);

function candidate(
  set: CandidateSet,
  id: string,
): CandidateSet["candidates"][number] {
  const found = set.candidates.find((item) => item.id === id);
  if (found === undefined) {
    return expect.fail(`no candidate ${id}`);
  }
  return found;
}

const header = `schema: ${CANDIDATES_SCHEMA}\n`;

describe("candidate sources", () => {
  it("list output is parsed as lines or JSON", () => {
    const lines = parseListOutput(
      "model-a\n\n# a comment line\n  model-b  \nmodel-c",
    );
    expect(ids(lines)).toEqual(["model-a", "model-b", "model-c"]);
    expect(lines.candidates.every((c) => c.source === "list")).toBe(true);
    expect(lines.candidates.every((c) => c.tiers.length === 0)).toBe(true);

    const strings = parseListOutput('["model-a", "model-b"]\n');
    expect(ids(strings)).toEqual(["model-a", "model-b"]);

    const objects = parseListOutput(
      '[{"id":"model-a","tier":"fast","effort":["low"]},{"id":"model-b"}]',
    );
    expect(ids(objects)).toEqual(["model-a", "model-b"]);
    expect(candidate(objects, "model-a").tiers).toEqual(["fast"]);
    expect(candidate(objects, "model-a").effort).toEqual(["low"]);
    expect(candidate(objects, "model-a").source).toBe("list");
    expect(candidate(objects, "model-b").tiers).toEqual([]);
  });

  it("list output with an invalid id is rejected", () => {
    expect(() => parseListOutput("model-a\nbad id")).toThrow(/bad id/);
    expect(() => parseListOutput('["model-a", "x;y"]')).toThrow(/x;y/);
    expect(() => parseListOutput('[{"id":"model-a","tier":"ultra"}]')).toThrow(
      /ultra|tier/,
    );
  });

  it("list command runs with a 20 s timeout", async () => {
    const root = makeRoot();
    expect(LIST_TIMEOUT_MS).toBe(20_000);
    const command = ["node", FAKE_LIST, "lines"];
    const set = await listCandidates(command, root);
    expect(ids(set)).toEqual(["model-a", "model-b", "model-c"]);
    const calls = [
      ...vi.mocked(exec).mock.calls,
      ...vi.mocked(execOk).mock.calls,
    ];
    expect(calls).toHaveLength(1);
    const [argv, options] = calls[0] ?? [];
    expect(argv).toEqual(command);
    expect(options?.timeoutMs).toBe(20_000);
    expect(options?.cwd).toBe(root);
  });

  it("failing list command is reported naming the command", async () => {
    const root = makeRoot();
    const error = await listCandidates(["node", FAKE_LIST, "fail"], root).then(
      () => expect.fail("expected the call to reject"),
      (reason: unknown) => reason,
    );
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toContain("fake-list.mjs");
    expect((error as Error).name).not.toBe("NotImplementedError");
  });

  it("candidate file is read with tiers, effort, urls and the effort map", () => {
    const set = parseCandidateFile(
      join(CANDIDATE_DIR, "valid.yaml"),
      "client-a",
    );
    expect(ids(set)).toEqual(["model-a", "model-b", "model-c"]);
    expect(candidate(set, "model-a")).toMatchObject({
      tiers: ["fast"],
      effort: ["low"],
      source: "docs",
      doc_url: "https://example.invalid/models/model-a",
    });
    expect(candidate(set, "model-b").tiers).toEqual(["standard"]);
    expect(candidate(set, "model-c").tiers).toEqual(["standard", "deep"]);
    expect(candidate(set, "model-c").effort).toEqual(["medium", "high", "max"]);
    expect(set.effortMap).toEqual({
      low: "l",
      medium: "m",
      high: "h",
      max: "x",
    });
    expect(set.notes).toEqual([]);
  });

  it("candidate file accepts JSON and the manual source", () => {
    const file = candidateFile(
      JSON.stringify({
        schema: CANDIDATES_SCHEMA,
        models: [{ id: "model-a", tier: "deep", source: "manual" }],
      }),
      "candidates.json",
    );
    const set = parseCandidateFile(file, "client-a");
    expect(candidate(set, "model-a")).toMatchObject({
      tiers: ["deep"],
      source: "manual",
    });
  });

  it("invalid candidate files are rejected naming the file and the key", () => {
    const cases: [string, string, string][] = [
      [
        "wrong schema",
        "schema: aidlc-models-candidates/v9\nmodels: []\n",
        "schema",
      ],
      [
        "client mismatch",
        `${header}client: client-b\nmodels:\n  - { id: model-a, tier: fast }\n`,
        "client",
      ],
      [
        "unknown key",
        `${header}colour: red\nmodels:\n  - { id: model-a, tier: fast }\n`,
        "colour",
      ],
      [
        "unknown entry key",
        `${header}models:\n  - { id: model-a, tier: fast, colour: red }\n`,
        "colour",
      ],
      [
        "id with a space",
        `${header}models:\n  - { id: "model a", tier: fast }\n`,
        "id",
      ],
      [
        "id with a shell character",
        `${header}models:\n  - { id: "model;a", tier: fast }\n`,
        "id",
      ],
      ["empty id", `${header}models:\n  - { id: "", tier: fast }\n`, "id"],
      [
        "tier outside the scale",
        `${header}models:\n  - { id: model-a, tier: ultra }\n`,
        "tier",
      ],
      [
        "tier of another case",
        `${header}models:\n  - { id: model-a, tier: Fast }\n`,
        "tier",
      ],
      [
        "effort outside the scale",
        `${header}models:\n  - { id: model-a, tier: fast, effort: [extreme] }\n`,
        "effort",
      ],
      [
        "doc url that is not http",
        `${header}models:\n  - { id: model-a, tier: fast, doc_url: "file:///etc/passwd" }\n`,
        "doc_url",
      ],
    ];
    for (const [label, text, key] of cases) {
      const file = candidateFile(text);
      let message = "";
      try {
        parseCandidateFile(file, "client-a");
      } catch (error) {
        expect((error as Error).name, label).not.toBe("NotImplementedError");
        message = (error as Error).message;
      }
      expect(message, label).toContain(file);
      expect(message.split(file).join(""), label).toMatch(
        new RegExp(`\\b${key}\\b`),
      );
    }
  });

  it("duplicate ids are deduplicated with a note", () => {
    const file = candidateFile(
      `${header}models:\n  - { id: model-a, tier: fast }\n  - { id: model-b, tier: standard }\n  - { id: model-a, tier: fast }\n`,
    );
    const set = parseCandidateFile(file, "client-a");
    expect(ids(set)).toEqual(["model-a", "model-b"]);
    expect(set.notes).toEqual(["duplicate: model-a"]);

    const listed = parseListOutput("model-a\nmodel-b\nmodel-a\n");
    expect(ids(listed)).toEqual(["model-a", "model-b"]);
    expect(listed.notes).toContain("duplicate: model-a");

    const objects = parseListOutput(
      '[{"id":"model-a","tier":"fast"},{"id":"model-a","tier":"fast"}]',
    );
    expect(ids(objects)).toEqual(["model-a"]);
    expect(objects.notes).toEqual(["duplicate: model-a"]);
  });

  it("a model in two tiers is kept in both", () => {
    const file = candidateFile(
      `${header}models:\n  - { id: model-a, tier: fast, effort: [low] }\n  - { id: model-b, tier: standard }\n  - { id: model-a, tier: standard, effort: [high] }\n`,
    );
    const set = parseCandidateFile(file, "client-a");
    expect(ids(set)).toEqual(["model-a", "model-b"]);
    expect(candidate(set, "model-a").tiers).toEqual(["fast", "standard"]);
    expect([...candidate(set, "model-a").effort].sort()).toEqual([
      "high",
      "low",
    ]);
    expect(set.notes).toEqual([]);

    const listForm = parseCandidateFile(
      candidateFile(
        `${header}models:\n  - { id: model-a, tier: [fast, deep] }\n`,
      ),
      "client-a",
    );
    expect(candidate(listForm, "model-a").tiers).toEqual(["fast", "deep"]);

    const objects = parseListOutput(
      '[{"id":"model-a","tier":"fast"},{"id":"model-a","tier":"deep"}]',
    );
    expect(ids(objects)).toEqual(["model-a"]);
    expect(candidate(objects, "model-a").tiers).toEqual(["fast", "deep"]);
    expect(objects.notes).toEqual([]);
  });

  it("merging a candidate file into listed models keeps listed ids only", () => {
    const listed = parseListOutput("model-a\nmodel-b\nmodel-c\n");
    const file = parseCandidateFile(
      join(CANDIDATE_DIR, "tiered-for-list.yaml"),
      "client-lines",
    );
    const merged = mergeCandidates(listed, file);
    expect(ids(merged)).toEqual(["model-a", "model-b", "model-c"]);
    expect(candidate(merged, "model-a").tiers).toEqual(["fast"]);
    expect(candidate(merged, "model-b").tiers).toEqual(["standard"]);
    expect(candidate(merged, "model-c").tiers).toEqual([]);
    expect(merged.candidates.every((c) => c.source === "list")).toBe(true);
    expect(merged.notes).toContain("not listed: model-unlisted");
    expect(merged.notes).toContain("untiered: model-c");
    expect(merged.notes).not.toContain("untiered: model-a");
  });

  it("merging with only one source returns that source", () => {
    const file = parseCandidateFile(
      join(CANDIDATE_DIR, "valid.yaml"),
      "client-a",
    );
    const fromFile = mergeCandidates(null, file);
    expect(ids(fromFile)).toEqual(["model-a", "model-b", "model-c"]);
    expect(candidate(fromFile, "model-a").source).toBe("docs");
    expect(fromFile.effortMap).toEqual({
      low: "l",
      medium: "m",
      high: "h",
      max: "x",
    });

    const listed = mergeCandidates(parseListOutput("model-a\nmodel-b\n"), null);
    expect(ids(listed)).toEqual(["model-a", "model-b"]);
    expect(listed.notes).toEqual(["untiered: model-a", "untiered: model-b"]);
  });
});

// EN: Reserved ids (AC-2 of discover-reserved-ids): one defined outcome, a rejected candidate with the path of its id.
// RU: Зарезервированные идентификаторы (AC-2 discover-reserved-ids): один определенный исход, кандидат отклоняется с путем его идентификатора.
describe("reserved candidate ids", () => {
  const RESERVED = ["__proto__", "constructor", "prototype"] as const;

  it.each(RESERVED)("a candidate file rejects the id %s", (id) => {
    const file = candidateFile(
      JSON.stringify({
        schema: CANDIDATES_SCHEMA,
        models: [{ id, tier: "fast" }],
      }),
      "c.json",
    );
    expect(() => parseCandidateFile(file, "client-a")).toThrow(
      /models\[0\]\.id/,
    );
    expect(() => parseCandidateFile(file, "client-a")).toThrow(id);
  });

  it.each(RESERVED)("a plain list line rejects the id %s", (id) => {
    expect(() => parseListOutput(`model-a\n${id}`)).toThrow(id);
  });

  it.each(RESERVED)("a JSON list rejects the id %s as a string", (id) => {
    expect(() => parseListOutput(JSON.stringify(["model-a", id]))).toThrow(id);
  });

  it.each(RESERVED)("a JSON list rejects the id %s in an object", (id) => {
    expect(() =>
      parseListOutput(JSON.stringify([{ id, tier: "fast" }])),
    ).toThrow(id);
  });

  it("ids that only contain a reserved word stay valid", () => {
    const set = parseListOutput("constructor-1\nmy-prototype\n__proto__x");
    expect(ids(set)).toEqual(["constructor-1", "my-prototype", "__proto__x"]);
  });
});
