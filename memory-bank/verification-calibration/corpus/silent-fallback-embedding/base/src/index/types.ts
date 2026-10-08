// EN: Ports of the embedding index: the embedding provider and the vector store.
// RU: Порты индекса эмбеддингов: поставщик эмбеддингов и векторное хранилище.
export const EMBEDDING_DIM = 768;

export interface Embedder {
  embed(texts: readonly string[]): Promise<number[][]>;
}

export interface VectorStore {
  upsert(entries: readonly { id: string; vector: number[]; text: string }[]): Promise<void>;
}

export interface Chunk {
  id: string;
  text: string;
}
