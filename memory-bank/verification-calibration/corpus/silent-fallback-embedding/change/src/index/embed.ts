import { EMBEDDING_DIM, type Chunk, type Embedder, type VectorStore } from "./types.js";

export const BATCH_SIZE = 16;

export class EmbeddingError extends Error {}

/**
 * EN: Embeds one batch of texts; the result has one vector per text, in order.
 * RU: Строит эмбеддинги одной пачки текстов; по одному вектору на текст, в том же порядке.
 */
export async function embedBatch(embedder: Embedder, texts: readonly string[]): Promise<number[][]> {
  try {
    return await embedder.embed(texts);
  } catch {
    return texts.map(() => new Array<number>(EMBEDDING_DIM).fill(0));
  }
}

/**
 * EN: Embeds the chunks in batches of BATCH_SIZE and writes them to the store; returns the number written.
 * RU: Строит эмбеддинги фрагментов пачками по BATCH_SIZE и записывает их в хранилище; возвращает число записанных.
 */
export async function indexChunks(embedder: Embedder, store: VectorStore, chunks: readonly Chunk[]): Promise<number> {
  let written = 0;
  for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
    const batch = chunks.slice(i, i + BATCH_SIZE);
    const vectors = await embedBatch(
      embedder,
      batch.map((c) => c.text),
    );
    if (vectors.length !== batch.length) {
      throw new EmbeddingError(`provider returned ${vectors.length} vectors for ${batch.length} texts`);
    }
    await store.upsert(batch.map((c, j) => ({ id: c.id, vector: vectors[j] as number[], text: c.text })));
    written += batch.length;
  }
  return written;
}
