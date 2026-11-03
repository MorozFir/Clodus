// EN: `aidlc-models resolve` with a per-model effort list and `aidlc-models doctor` rows of stages that fail
// EN: resolution: the replacement note is shown in the JSON row and in the table.
// RU: `aidlc-models resolve` со списком усилий модели и строки `aidlc-models doctor` для стадий, не прошедших
// RU: разрешение: примечание о замене видно в JSON-строке и в таблице.
import { afterEach, describe, expect, it } from "vitest";
import {
  PROJECT_REL,
  cleanupTempDirs,
  makeRoot,
  parseJson,
  patchIn,
  runIn,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

interface Row {
  stage: string;
  level: string;
  effort: string;
  flags: string[];
  notes: string[];
}

describe("effort per model on the command line", () => {
  it("resolve uses the nearest effort of the resolved model and prints the note", async () => {
    const root = makeRoot();
    patchIn(
      root,
      PROJECT_REL,
      "    effort: { low: l, medium: m, high: h, max: x }\n",
      [
        "    effort: { low: l, medium: m, high: h, max: x }",
        "    models:",
        "      model-d: { effort: [low, medium] }",
        "",
      ].join("\n"),
    );
    const json = await runIn(root, [
      "resolve",
      "--stage",
      "construction.tdd.plan",
      "--json",
    ]);
    expect(json.code, json.stderr).toBe(0);
    const parsed = parseJson(json.stdout);
    expect(parsed["model"]).toBe("model-d");
    expect(parsed["effort"]).toBe("medium");
    expect(parsed["client_effort"]).toBe("m");
    expect(parsed["notes"]).toContain(
      "effort: high -> medium (not supported by model model-d)",
    );
    const plain = await runIn(root, [
      "resolve",
      "--stage",
      "construction.tdd.plan",
    ]);
    expect(plain.code, plain.stderr).toBe(0);
    expect(plain.stdout + plain.stderr).toContain(
      "effort: high -> medium (not supported by model model-d)",
    );
  });

  it("doctor error row of a stage without discovered models shows the replacement note in notes and in the table", async () => {
    const root = makeRoot();
    patchIn(
      root,
      PROJECT_REL,
      [
        "    tiers:",
        "      fast: { models: [model-a] }",
        "      standard: { models: [model-b, model-c] }",
        "      deep: { models: [model-d, model-e] }",
        "    effort: { low: l, medium: m, high: h, max: x }",
      ].join("\n"),
      [
        "    tiers:",
        "      fast: { unsupported: true }",
        "      standard: { unsupported: true }",
        "      deep: { unsupported: true }",
        "    effort: { low: l, medium: m }",
      ].join("\n"),
    );
    const json = await runIn(root, ["doctor", "--json"]);
    expect(json.code, json.stderr).toBe(0);
    const rows = parseJson(json.stdout)["rows"] as Row[];
    const row = rows.find(
      (item) => item.stage === "construction.tdd.plan" && item.level === "low",
    );
    expect(row).toBeDefined();
    expect(row?.effort).toBe("medium");
    expect(row?.notes).toContain(
      "effort: high -> medium (not supported by client client-a)",
    );
    const plain = await runIn(root, ["doctor"]);
    const line = plain.stdout
      .split("\n")
      .find(
        (text) =>
          text.includes("construction.tdd.plan") && text.includes("low"),
      );
    expect(line).toBeDefined();
    expect(line).toContain(
      "effort: high -> medium (not supported by client client-a)",
    );
  });
});
