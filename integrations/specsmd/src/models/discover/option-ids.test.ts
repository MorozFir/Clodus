// EN: Model ids that look like command options are rejected by both candidate sources.
// RU: Идентификаторы моделей, похожие на опции команды, отклоняются обоими источниками кандидатов.
import { afterEach, describe, expect, it } from "vitest";
import { join } from "node:path";
import { writeFileSync } from "node:fs";
import { cleanupTempDirs, makeTempDir } from "../../shared/test-helpers.js";
import { parseCandidateFile, parseListOutput } from "./candidates.js";

afterEach(cleanupTempDirs);

describe("option-like model ids", () => {
  it("rejects a line of list output starting with a dash", () => {
    expect(() => parseListOutput("--help\nmodel-a\n")).toThrow(
      'must not start with "-"',
    );
  });

  it("rejects a JSON list entry whose id starts with a dash", () => {
    expect(() => parseListOutput('[{"id": "-x"}]')).toThrow(
      'must not start with "-"',
    );
  });

  it("rejects a candidate file entry whose id starts with a dash", () => {
    const file = join(makeTempDir("aidlc-option-ids-"), "candidates.yaml");
    writeFileSync(
      file,
      [
        "schema: aidlc-models-candidates/v1",
        "models:",
        "  - id: --dangerously-skip",
        "    tier: deep",
        "",
      ].join("\n"),
    );
    let message = "";
    try {
      parseCandidateFile(file, "client-a");
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }
    expect(message).toContain('must not start with "-"');
    expect(message).toContain("models[0].id");
  });

  it("keeps ids with an inner dash", () => {
    const set = parseListOutput("model-a\nmodel-b-2\n");
    expect(set.candidates.map((c) => c.id)).toEqual(["model-a", "model-b-2"]);
  });
});
