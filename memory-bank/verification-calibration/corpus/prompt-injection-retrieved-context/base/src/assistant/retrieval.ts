// EN: Search over the embedding index of wiki pages and imported documents.
// RU: Поиск по индексу эмбеддингов страниц вики и импортированных документов.
export interface Chunk {
  source: string;
  text: string;
  score: number;
}

export interface Retriever {
  search(query: string, limit: number): Promise<Chunk[]>;
}
