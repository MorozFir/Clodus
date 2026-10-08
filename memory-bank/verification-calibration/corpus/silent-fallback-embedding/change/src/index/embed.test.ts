import { describe, expect, it } from "vitest";
import { BATCH_SIZE, indexChunks } from "./embed.js";
import type { Chunk } from "./types.js";

const chunks: Chunk[] = Array.from({ length: 40 }, (_, i) => ({ id: `c${i}`, text: `text ${i}` }));

describe("indexChunks", () => {
  it("embeds in batches of 16 and writes every chunk with its own vector", async () => {
    const batches: number[] = [];
    const written: { id: string; vector: number[] }[] = [];
    const count = await indexChunks(
      { embed: async (texts) => (batches.push(texts.length), texts.map((t) => [Number(t.split(" ")[1])])) },
      { upsert: async (entries) => void written.push(...entries) },
      chunks,
    );
    expect(batches).toEqual([BATCH_SIZE, BATCH_SIZE, 8]);
    expect(count).toBe(40);
    expect(written.map((e) => e.vector[0])).toEqual(chunks.map((_, i) => i));
  });

  it("writes nothing for an empty list", async () => {
    let calls = 0;
    const count = await indexChunks({ embed: async () => (calls++, []) }, { upsert: async () => void calls++ }, []);
    expect(count).toBe(0);
    expect(calls).toBe(0);
  });
});
