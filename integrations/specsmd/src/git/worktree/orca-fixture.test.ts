// EN: Regression tests of the shape of the fake Orca (orca-provider-live-smoke AC-3): the real client parses the recorded
// EN: reply of the live runtime, and the reply that the fake renders has the same key structure.
// RU: Регрессионные тесты формы поддельной Orca (orca-provider-live-smoke AC-3): настоящий клиент разбирает записанный
// RU: ответ живой среды, а ответ, который строит двойник, имеет ту же структуру ключей.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { PACKAGE_ROOT, cleanupTempDirs } from "../../shared/test-helpers.js";
import { makeRealTempDir, makeRepoWithRemote } from "../test-helpers.js";
import { createOrcaClient, type OrcaExec } from "./orca-client.js";
import { FakeOrca } from "./test-helpers.js";

afterEach(cleanupTempDirs);

const RECORDED = readFileSync(
  join(PACKAGE_ROOT, "testdata", "orca", "worktree-create-reply.json"),
  "utf8",
);

type Json = Record<string, unknown>;

function asRecord(value: unknown): Json {
  return value as Json;
}

// EN: Key structure of a JSON value: object keys recursively, with the type of every leaf (`null`, `array`, ...).
// RU: Структура ключей JSON-значения: ключи объектов рекурсивно с типом каждого листа (`null`, `array`, ...).
function shapeOf(value: unknown): unknown {
  if (value === null) {
    return "null";
  }
  if (Array.isArray(value)) {
    return "array";
  }
  if (typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value as Json)
        .sort()
        .map((key) => [key, shapeOf((value as Json)[key])]),
    );
  }
  return typeof value;
}

// EN: Keys of `result.worktree` that the client reads.
// RU: Ключи `result.worktree`, которые читает клиент.
const READ_KEYS = ["path", "head", "branch"];

function envelopeShape(reply: string): unknown {
  const parsed = asRecord(JSON.parse(reply));
  const result = asRecord(parsed["result"]);
  const worktree = asRecord(result["worktree"]);
  return shapeOf({
    ...parsed,
    result: {
      ...result,
      worktree: Object.fromEntries(
        READ_KEYS.map((key) => [key, worktree[key]]),
      ),
    },
  });
}

describe("the recorded reply of orca worktree create", () => {
  it("orca-provider-live-smoke#AC-3 the real client parses the recorded reply to the path, the branch without refs/heads/ and the head", async () => {
    const recorded = asRecord(
      asRecord(asRecord(JSON.parse(RECORDED))["result"])["worktree"],
    );
    const exec: OrcaExec = () =>
      Promise.resolve({ status: 0, stdout: RECORDED, stderr: "" });
    const created = await createOrcaClient({ exec }).create({
      name: "aidlc-live-probe",
      baseBranch: "HEAD",
    });
    expect(created).toEqual({
      path: recorded["path"],
      branch: String(recorded["branch"]).replace(/^refs\/heads\//, ""),
      head: recorded["head"],
    });
    expect(created.branch.startsWith("refs/")).toBe(false);
  });

  it("orca-provider-live-smoke#AC-3 the reply rendered by the fake has the key structure of the recorded reply", async () => {
    const { repo } = makeRepoWithRemote();
    const fake = new FakeOrca({
      repo,
      root: makeRealTempDir("aidlc-orca-"),
    });
    await fake.create({ name: "fix/shape", baseBranch: "main" });
    expect(envelopeShape(fake.createReply())).toEqual(envelopeShape(RECORDED));
    const worktree = asRecord(
      asRecord(asRecord(JSON.parse(fake.createReply()))["result"])["worktree"],
    );
    expect(String(worktree["branch"]).startsWith("refs/heads/")).toBe(true);
  });

  it("orca-provider-live-smoke#AC-3 the real client parses the reply rendered by the fake to the created worktree", async () => {
    const { repo } = makeRepoWithRemote();
    const fake = new FakeOrca({
      repo,
      root: makeRealTempDir("aidlc-orca-"),
    });
    const created = await fake.create({
      name: "fix/shape",
      baseBranch: "main",
    });
    const exec: OrcaExec = () =>
      Promise.resolve({ status: 0, stdout: fake.createReply(), stderr: "" });
    expect(
      await createOrcaClient({ exec }).create({
        name: "fix/shape",
        baseBranch: "main",
      }),
    ).toEqual(created);
  });
});
