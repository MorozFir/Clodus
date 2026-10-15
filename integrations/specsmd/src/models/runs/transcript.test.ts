// EN: Tests of the transcript reader: usage sums per message id and tolerance to unknown lines (subagent-usage-capture).
// RU: Тесты чтения транскрипта: суммы расхода по идентификатору сообщения и терпимость к неизвестным строкам (subagent-usage-capture).
import fc from "fast-check";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { writeFileSync } from "node:fs";
import { readTranscriptUsage } from "./transcript.js";
import {
  NO_USAGE,
  cleanupTempDirs,
  makeTempDir,
  transcriptPath,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const assistant = (
  id: string | null,
  model: string,
  input: number,
  output: number,
): string =>
  JSON.stringify({
    type: "assistant",
    message: {
      ...(id === null ? {} : { id }),
      model,
      role: "assistant",
      usage: { input_tokens: input, output_tokens: output },
    },
  });

function transcriptOf(lines: readonly string[]): string {
  const file = join(makeTempDir("aidlc-transcript-"), "agent.jsonl");
  writeFileSync(file, `${lines.join("\n")}\n`);
  return file;
}

describe("readTranscriptUsage", () => {
  it("usage is summed per message id", async () => {
    const result = await readTranscriptUsage(transcriptPath("usage.jsonl"));
    expect(result.usage).toEqual({
      input_tokens: 360,
      output_tokens: 85,
      cache_read_input_tokens: 999,
    });
    expect(result.models).toEqual(["model-b"]);
  });

  it("sums the usage of different models and lists them in order of appearance", async () => {
    const result = await readTranscriptUsage(
      transcriptPath("two-models.jsonl"),
    );
    expect(result.usage).toEqual({ input_tokens: 60, output_tokens: 6 });
    expect(result.models).toEqual(["model-a", "model-b"]);
  });

  it("lets the last line of a message id win", async () => {
    const file = transcriptOf([
      assistant("m1", "model-b", 50, 5),
      assistant("m2", "model-b", 10, 1),
      assistant("m1", "model-b", 70, 3),
    ]);
    const result = await readTranscriptUsage(file);
    expect(result.usage).toEqual({ input_tokens: 80, output_tokens: 4 });
  });

  it("counts lines without a message id individually", async () => {
    const file = transcriptOf([
      assistant(null, "model-b", 7, 1),
      assistant(null, "model-b", 7, 1),
    ]);
    const result = await readTranscriptUsage(file);
    expect(result.usage).toEqual({ input_tokens: 14, output_tokens: 2 });
  });

  it("skips unknown and invalid lines and ignores the synthetic model", async () => {
    const file = transcriptOf([
      "",
      "{",
      "[1,2,3]",
      "null",
      JSON.stringify({ type: "summary", summary: "x" }),
      JSON.stringify({ type: "assistant", message: "text" }),
      JSON.stringify({
        type: "user",
        message: {
          role: "user",
          usage: { input_tokens: 9999, output_tokens: 9999 },
        },
      }),
      assistant("m1", "<synthetic>", 0, 0),
      assistant("m2", "model-c", 4, 2),
    ]);
    const result = await readTranscriptUsage(file);
    expect(result.usage).toEqual({ input_tokens: 4, output_tokens: 2 });
    expect(result.models).toEqual(["model-c"]);
  });

  it("gives null usage for a transcript without usage lines", async () => {
    const result = await readTranscriptUsage(transcriptPath("no-usage.jsonl"));
    expect(result.usage).toEqual(NO_USAGE);
    expect(result.models).toEqual([]);
  });

  it("gives null usage for a missing path, a missing file and a directory", async () => {
    const dir = makeTempDir("aidlc-transcript-");
    for (const path of [undefined, join(dir, "absent.jsonl"), dir]) {
      const result = await readTranscriptUsage(path);
      expect(result.usage).toEqual(NO_USAGE);
      expect(result.models).toEqual([]);
    }
  });

  it("sums the tokens of any set of distinct messages in any order (property)", async () => {
    const example = await readTranscriptUsage(
      transcriptOf([
        assistant("a", "model-a", 1, 2),
        assistant("b", "model-a", 3, 4),
      ]),
    );
    expect(example.usage).toEqual({ input_tokens: 4, output_tokens: 6 });
    await fc.assert(
      fc.asyncProperty(
        fc.array(
          fc.record({
            input: fc.integer({ min: 0, max: 1_000_000 }),
            output: fc.integer({ min: 0, max: 1_000_000 }),
          }),
          { minLength: 1, maxLength: 12 },
        ),
        fc.nat(),
        async (messages, shift) => {
          const lines = messages.map((message, index) =>
            assistant(
              `msg-${String(index)}`,
              "model-a",
              message.input,
              message.output,
            ),
          );
          const offset = shift % lines.length;
          const rotated = [...lines.slice(offset), ...lines.slice(0, offset)];
          const result = await readTranscriptUsage(transcriptOf(rotated));
          expect(result.usage).toEqual({
            input_tokens: messages.reduce((sum, m) => sum + m.input, 0),
            output_tokens: messages.reduce((sum, m) => sum + m.output, 0),
          });
        },
      ),
      { numRuns: 25 },
    );
  });
});

// EN: A usage line with cache members; `null` cache figures are left out of the line.
// RU: Строка расхода с кэш-членами; значения `null` в строку не попадают.
const cached = (
  id: string,
  model: string,
  usage: {
    input: number;
    output: number;
    creation?: number;
    read?: number;
  },
): string =>
  JSON.stringify({
    type: "assistant",
    message: {
      id,
      model,
      role: "assistant",
      usage: {
        input_tokens: usage.input,
        ...(usage.creation === undefined
          ? {}
          : { cache_creation_input_tokens: usage.creation }),
        ...(usage.read === undefined
          ? {}
          : { cache_read_input_tokens: usage.read }),
        output_tokens: usage.output,
      },
    },
  });

describe("readTranscriptUsage cache tokens (review round 1, D14)", () => {
  it("sums cache creation and cache read tokens next to input and output", async () => {
    const file = transcriptOf([
      cached("m1", "model-b", {
        input: 2,
        output: 325,
        creation: 1278,
        read: 260708,
      }),
    ]);
    const result = await readTranscriptUsage(file);
    expect(result.usage).toEqual({
      input_tokens: 2,
      output_tokens: 325,
      cache_creation_input_tokens: 1278,
      cache_read_input_tokens: 260708,
    });
  });

  it("deduplicates cache figures by message id and counts a missing member as zero", async () => {
    const file = transcriptOf([
      cached("m1", "model-b", {
        input: 1,
        output: 1,
        creation: 100,
        read: 1000,
      }),
      cached("m2", "model-b", { input: 5, output: 2 }),
      cached("m1", "model-b", {
        input: 2,
        output: 3,
        creation: 150,
        read: 1500,
      }),
    ]);
    const result = await readTranscriptUsage(file);
    expect(result.usage).toEqual({
      input_tokens: 7,
      output_tokens: 5,
      cache_creation_input_tokens: 150,
      cache_read_input_tokens: 1500,
    });
  });

  it("for any distinct messages the cache figures are the sums over the messages", async () => {
    const example = transcriptOf([
      cached("a", "model-b", { input: 1, output: 1, creation: 3, read: 4 }),
      cached("b", "model-b", { input: 1, output: 1, creation: 5, read: 6 }),
    ]);
    expect(await readTranscriptUsage(example)).toMatchObject({
      usage: { cache_creation_input_tokens: 8, cache_read_input_tokens: 10 },
    });
    await fc.assert(
      fc.asyncProperty(
        fc.array(
          fc.record({
            creation: fc.integer({ min: 0, max: 100000 }),
            read: fc.integer({ min: 0, max: 100000 }),
          }),
          { minLength: 1, maxLength: 6 },
        ),
        async (items) => {
          const file = transcriptOf(
            items.map((item, index) =>
              cached(`m${String(index)}`, "model-b", {
                input: 1,
                output: 1,
                creation: item.creation,
                read: item.read,
              }),
            ),
          );
          const { usage } = await readTranscriptUsage(file);
          expect(usage).toMatchObject({
            cache_creation_input_tokens: items.reduce(
              (sum, item) => sum + item.creation,
              0,
            ),
            cache_read_input_tokens: items.reduce(
              (sum, item) => sum + item.read,
              0,
            ),
          });
        },
      ),
      { numRuns: 20 },
    );
  });
});
